variable "project_id" {
  description = "Google Cloud project ID for SentinelPay Ops deployment."
  type        = string
}

variable "region" {
  description = "Primary GCP region for Cloud Run, Artifact Registry, and Cloud SQL."
  type        = string
  default     = "us-central1"
}

variable "service_name" {
  description = "Base name for Cloud Run service and supporting resources."
  type        = string
  default     = "sentinelpay-ops"
}

variable "environment" {
  description = "Deployment environment label (e.g., dev, staging, prod)."
  type        = string
  default     = "prod"
}

variable "image_tag" {
  description = "Container image tag deployed from Artifact Registry."
  type        = string
  default     = "latest"
}

variable "db_tier" {
  description = "Cloud SQL PostgreSQL machine tier for ADK session persistence."
  type        = string
  default     = "db-custom-1-3840"
}

variable "min_instances" {
  description = "Minimum Cloud Run v2 container instances."
  type        = number
  default     = 0
}

variable "max_instances" {
  description = "Maximum Cloud Run v2 container instances."
  type        = number
  default     = 5
}

variable "enable_cloud_dlp" {
  description = "Enable Cloud DLP inspection hook in runtime config."
  type        = bool
  default     = false
}

variable "enable_model_armor" {
  description = "Enable Model Armor guardrail hook in runtime config."
  type        = bool
  default     = false
}

variable "enable_cloud_trace" {
  description = "Enable Cloud Trace OTel export in runtime config."
  type        = bool
  default     = true
}

variable "allow_unauthenticated" {
  description = "Allow public HTTPS access to Cloud Run UI (set false behind IAP/LB in enterprise)."
  type        = bool
  default     = false
}
