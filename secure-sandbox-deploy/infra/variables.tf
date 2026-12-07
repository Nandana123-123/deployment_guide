variable "owner" {
  type        = string
  description = "Your name — required sandbox tag."
}

variable "name_suffix" {
  type        = string
  description = "Globally unique suffix (e.g. initials + number)."
}

variable "account_id" {
  type        = string
  description = "AWS account id from aws sts get-caller-identity."
}

variable "region" {
  type    = string
  default = "ap-south-2"
}

variable "aws_profile" {
  type        = string
  default     = ""
  description = "SSO profile name; empty uses default credential chain."
}

variable "permissions_boundary_arn" {
  type        = string
  description = "Sandbox IAM permissions boundary ARN."
}

variable "expires_tag" {
  type        = string
  default     = "2026-12-31"
  description = "Resource cleanup hint tag (YYYY-MM-DD)."
}

variable "demo_user_password" {
  type        = string
  sensitive   = true
  description = "Initial Cognito password for the demo user (synthetic lab only)."
}

variable "additional_cognito_users" {
  type        = map(string)
  sensitive   = true
  default     = {}
  description = "Extra website logins: username => initial password (lab only). Example: teammate@alias.sandbox"
}

variable "cognito_viewer_usernames" {
  type        = list(string)
  default     = []
  description = "Cognito usernames in the viewer group (cannot switch cloud fixtures)."
}

variable "budget_email" {
  type        = string
  description = "Email for billing budget notifications."
}

variable "monthly_budget_usd" {
  type    = number
  default = 25
}

variable "enable_waf" {
  type        = bool
  default     = false
  description = "Attach WAF to CloudFront (adds monthly cost)."
}

variable "enable_waf_managed_rules" {
  type        = bool
  default     = true
  description = "When WAF is on, use AWSManagedRulesCommonRuleSet (SQLi/XSS at edge). Small extra WAF $."
}

variable "enable_guardduty" {
  type        = bool
  default     = false
  description = "Account GuardDuty detector (low monthly cost; strong for competition demos)."
}

variable "enable_s3_access_logging" {
  type        = bool
  default     = true
  description = "S3 access logs to a dedicated log bucket with 14-day expiry (cents)."
}

variable "alarm_email" {
  type        = string
  default     = ""
  description = "Email for CloudWatch alarm SNS; empty uses budget_email."
}

variable "geo_country_codes" {
  type        = list(string)
  default     = []
  description = "If non-empty, CloudFront geo-restricts viewers to these ISO country codes (free; empty = worldwide)."
}

variable "lambda_reserved_concurrency" {
  type        = number
  default     = 0
  description = "Cap parallel API Lambda runs. 0 = off (sandbox accounts often cannot reserve). Try 2–5 only if apply succeeds."
}

variable "log_retention_days" {
  type    = number
  default = 14
}

variable "enable_cognito_advanced_security" {
  type        = bool
  default     = false
  description = "Cognito Advanced Security (AUDIT): risky login detection; optional extra cost."
}