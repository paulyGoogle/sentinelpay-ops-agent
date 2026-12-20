provider "google" {
  project = var.project_id
  region  = var.region
}

locals {
  common_labels = {
    app         = "sentinelpay-ops"
    environment = var.environment
    managed_by  = "terraform"
  }

  sa_roles = toset([
    "roles/aiplatform.user",
    "roles/secretmanager.secretAccessor",
    "roles/cloudtrace.agent",
    "roles/logging.logWriter",
    "roles/cloudsql.client",
  ])

  required_apis = toset([
    "aiplatform.googleapis.com",
    "artifactregistry.googleapis.com",
    "cloudtrace.googleapis.com",
    "logging.googleapis.com",
    "run.googleapis.com",
    "secretmanager.googleapis.com",
    "sqladmin.googleapis.com",
  ])
}

resource "google_project_service" "apis" {
  for_each           = local.required_apis
  project            = var.project_id
  service            = each.value
  disable_on_destroy = false
}

# 1. Least-Privilege Runtime Service Account
resource "google_service_account" "runtime_sa" {
  account_id   = "${var.service_name}-sa"
  display_name = "SentinelPay Ops Cloud Run Runtime Service Account"
  description  = "Least-privilege identity for SentinelPay Ops ADK agent runtime."
  depends_on   = [google_project_service.apis]
}

resource "google_project_iam_member" "runtime_sa_roles" {
  for_each = local.sa_roles
  project  = var.project_id
  role     = each.value
  member   = "serviceAccount:${google_service_account.runtime_sa.email}"
}

# 2. Artifact Registry for Container Images
resource "google_artifact_registry_repository" "container_repo" {
  location      = var.region
  repository_id = var.service_name
  description   = "Docker repository for SentinelPay Ops container images."
  format        = "DOCKER"
  labels        = local.common_labels
  depends_on    = [google_project_service.apis]
}

# 3. Secret Manager Secret (version populated out-of-band by operator/CI)
resource "google_secret_manager_secret" "gemini_api_key" {
  secret_id = "gemini-api-key"
  labels    = local.common_labels

  replication {
    auto {}
  }

  depends_on = [google_project_service.apis]
}

resource "google_secret_manager_secret_iam_member" "runtime_secret_accessor" {
  secret_id = google_secret_manager_secret.gemini_api_key.secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.runtime_sa.email}"
}

# 4. Cloud SQL PostgreSQL Instance for Production ADK Session Persistence
resource "random_id" "db_suffix" {
  byte_length = 3
}

resource "random_password" "db_password" {
  length  = 24
  special = false
}

resource "google_sql_database_instance" "sessions_pg" {
  name             = "${var.service_name}-pg-${random_id.db_suffix.hex}"
  database_version = "POSTGRES_16"
  region           = var.region

  deletion_protection = false

  settings {
    tier              = var.db_tier
    availability_type = "ZONAL"
    disk_autoresize   = true

    backup_configuration {
      enabled                        = true
      point_in_time_recovery_enabled = true
    }

    ip_configuration {
      ipv4_enabled = true
    }

    user_labels = local.common_labels
  }

  depends_on = [google_project_service.apis]
}

resource "google_sql_database" "sentinelpay_db" {
  name     = "sentinelpay_ops"
  instance = google_sql_database_instance.sessions_pg.name
}

resource "google_sql_user" "sentinelpay_user" {
  name     = "sentinelpay_app"
  instance = google_sql_database_instance.sessions_pg.name
  password = random_password.db_password.result
}

# 5. Cloud Run v2 Service
resource "google_cloud_run_v2_service" "sentinelpay_service" {
  name     = var.service_name
  location = var.region
  ingress  = "INGRESS_TRAFFIC_ALL"
  labels   = local.common_labels

  template {
    service_account = google_service_account.runtime_sa.email

    scaling {
      min_instance_count = var.min_instances
      max_instance_count = var.max_instances
    }

    volumes {
      name = "cloudsql"
      cloud_sql_instance {
        instances = [google_sql_database_instance.sessions_pg.connection_name]
      }
    }

    containers {
      image = "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.container_repo.repository_id}/${var.service_name}:${var.image_tag}"

      ports {
        container_port = 8080
      }

      resources {
        limits = {
          cpu    = "2"
          memory = "2Gi"
        }
      }

      volume_mounts {
        name       = "cloudsql"
        mount_path = "/cloudsql"
      }

      env {
        name  = "GCP_PROJECT_ID"
        value = var.project_id
      }

      env {
        name  = "SECRET_NAME"
        value = google_secret_manager_secret.gemini_api_key.secret_id
      }

      env {
        name  = "ENABLE_CLOUD_DLP"
        value = tostring(var.enable_cloud_dlp)
      }

      env {
        name  = "ENABLE_MODEL_ARMOR"
        value = tostring(var.enable_model_armor)
      }

      env {
        name  = "ENABLE_CLOUD_TRACE"
        value = tostring(var.enable_cloud_trace)
      }

      env {
        name  = "CLOUD_SQL_CONNECTION_NAME"
        value = google_sql_database_instance.sessions_pg.connection_name
      }

      env {
        name  = "ADK_SESSION_DB_URL"
        value = "postgresql+asyncpg://${google_sql_user.sentinelpay_user.name}:${random_password.db_password.result}@/${google_sql_database.sentinelpay_db.name}?host=/cloudsql/${google_sql_database_instance.sessions_pg.connection_name}"
      }

      env {
        name = "GEMINI_API_KEY"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.gemini_api_key.secret_id
            version = "latest"
          }
        }
      }

      startup_probe {
        http_get {
          path = "/api/health"
          port = 8080
        }
        initial_delay_seconds = 5
        period_seconds        = 10
        failure_threshold     = 6
      }

      liveness_probe {
        http_get {
          path = "/api/health"
          port = 8080
        }
        period_seconds = 30
      }
    }
  }

  depends_on = [
    google_project_iam_member.runtime_sa_roles,
    google_secret_manager_secret_iam_member.runtime_secret_accessor,
    google_sql_database.sentinelpay_db,
    google_sql_user.sentinelpay_user,
  ]
}

resource "google_cloud_run_v2_service_iam_member" "public_invoker" {
  count    = var.allow_unauthenticated ? 1 : 0
  project  = var.project_id
  location = var.region
  name     = google_cloud_run_v2_service.sentinelpay_service.name
  role     = "roles/run.invoker"
  member   = "allUsers"
}
