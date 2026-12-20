output "service_url" {
  description = "HTTPS endpoint URL of the deployed SentinelPay Ops Cloud Run v2 service."
  value       = google_cloud_run_v2_service.sentinelpay_service.uri
}

output "artifact_registry_repository" {
  description = "Full Artifact Registry Docker repository path."
  value       = "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.container_repo.repository_id}"
}

output "service_account_email" {
  description = "Least-privilege runtime service account email."
  value       = google_service_account.runtime_sa.email
}

output "secret_id" {
  description = "Secret Manager secret ID storing the Gemini API key."
  value       = google_secret_manager_secret.gemini_api_key.secret_id
}

output "cloud_sql_connection_name" {
  description = "Cloud SQL PostgreSQL instance connection name for ADK sessions."
  value       = google_sql_database_instance.sessions_pg.connection_name
}
