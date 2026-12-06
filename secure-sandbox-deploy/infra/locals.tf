locals {
  prefix = "cspm-${var.name_suffix}"

  alarm_email = var.alarm_email != "" ? var.alarm_email : var.budget_email

  common_tags = {
    owner  = var.owner
    stack  = local.prefix
  }

  cognito_domain_prefix = replace("${local.prefix}-auth", "_", "-")
}