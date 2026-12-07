output "site_url" {
  value       = "https://${aws_cloudfront_distribution.main.domain_name}/"
  description = "Open in browser after deploy.ps1 uploads the UI."
}

output "cognito_user_pool_id" {
  value = aws_cognito_user_pool.main.id
}

output "cognito_client_id" {
  value = aws_cognito_user_pool_client.spa.id
}

output "cognito_region" {
  value = var.region
}

output "demo_username" {
  value = aws_cognito_user.demo.username
}

output "data_bucket" {
  value = aws_s3_bucket.data.id
}

output "ui_bucket" {
  value = aws_s3_bucket.ui.id
}

output "cloudfront_distribution_id" {
  value = aws_cloudfront_distribution.main.id
}

output "api_gateway_endpoint" {
  value = aws_apigatewayv2_api.http.api_endpoint
}

output "security_features" {
  description = "Enabled controls (paste into lab checklist / presentation)."
  value = {
    cognito_jwt_login       = true
    api_origin_secret       = true
    geo_restricted          = length(var.geo_country_codes) > 0
    geo_countries           = var.geo_country_codes
    waf_enabled             = var.enable_waf
    waf_managed_rules       = var.enable_waf && var.enable_waf_managed_rules
    guardduty_enabled       = var.enable_guardduty
    s3_access_logging       = var.enable_s3_access_logging
    alarm_email             = local.alarm_email
    synthetic_data_only     = true
    security_events_table   = true
    security_dashboard_api  = true
  }
}

output "security_events_table" {
  value = aws_dynamodb_table.security_events.name
}