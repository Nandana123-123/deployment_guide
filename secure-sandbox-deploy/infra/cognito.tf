resource "aws_cognito_user_pool" "main" {
  name = "${local.prefix}-users"

  username_configuration {
    case_sensitive = false
  }

  mfa_configuration = "OPTIONAL"

  software_token_mfa_configuration {
    enabled = true
  }

  password_policy {
    minimum_length    = 12
    require_lowercase = true
    require_numbers   = true
    require_symbols   = true
    require_uppercase = true
  }

  admin_create_user_config {
    allow_admin_create_user_only = true
  }

  account_recovery_setting {
    recovery_mechanism {
      name     = "verified_email"
      priority = 1
    }
  }

  schema {
    name                = "email"
    attribute_data_type = "String"
    required            = true
    mutable             = true
  }

  dynamic "user_pool_add_ons" {
    for_each = var.enable_cognito_advanced_security ? [1] : []
    content {
      advanced_security_mode = "AUDIT"
    }
  }
}

resource "aws_cognito_user_pool_client" "spa" {
  name         = "${local.prefix}-spa"
  user_pool_id = aws_cognito_user_pool.main.id

  generate_secret = false

  explicit_auth_flows = [
    "ALLOW_USER_PASSWORD_AUTH",
    "ALLOW_REFRESH_TOKEN_AUTH",
    "ALLOW_USER_SRP_AUTH",
  ]

  supported_identity_providers = ["COGNITO"]

  prevent_user_existence_errors = "ENABLED"

  enable_token_revocation = true

  access_token_validity  = 1
  id_token_validity      = 1
  refresh_token_validity = 7

  token_validity_units {
    access_token  = "hours"
    id_token      = "hours"
    refresh_token = "days"
  }

  # Login uses USER_PASSWORD_AUTH from the SPA (no Hosted UI redirect).
  allowed_oauth_flows_user_pool_client = false
}

resource "aws_cognito_user_pool_domain" "main" {
  domain       = local.cognito_domain_prefix
  user_pool_id = aws_cognito_user_pool.main.id
}

resource "aws_cognito_user" "demo" {
  user_pool_id = aws_cognito_user_pool.main.id
  username     = "demo@${var.owner}.sandbox"

  attributes = {
    email          = "demo@${var.owner}.sandbox"
    email_verified = "true"
  }

  message_action = "SUPPRESS"
}

resource "null_resource" "demo_permanent_password" {
  triggers = {
    user_id = aws_cognito_user.demo.username
  }

  provisioner "local-exec" {
    command     = "aws cognito-idp admin-set-user-password --user-pool-id ${aws_cognito_user_pool.main.id} --username ${aws_cognito_user.demo.username} --password \"${var.demo_user_password}\" --permanent ${var.aws_profile != "" ? "--profile ${var.aws_profile}" : ""}"
    interpreter = ["PowerShell", "-Command"]
  }

  depends_on = [aws_cognito_user.demo]
}

resource "aws_cognito_user" "additional" {
  for_each = toset(nonsensitive(keys(var.additional_cognito_users)))

  user_pool_id = aws_cognito_user_pool.main.id
  username     = each.value

  attributes = {
    email          = each.value
    email_verified = "true"
  }

  message_action = "SUPPRESS"
}

resource "null_resource" "additional_permanent_password" {
  for_each = toset(nonsensitive(keys(var.additional_cognito_users)))

  triggers = {
    user_id = each.value
  }

  provisioner "local-exec" {
    command     = "aws cognito-idp admin-set-user-password --user-pool-id ${aws_cognito_user_pool.main.id} --username ${each.value} --password \"${var.additional_cognito_users[each.value]}\" --permanent ${var.aws_profile != "" ? "--profile ${var.aws_profile}" : ""}"
    interpreter = ["PowerShell", "-Command"]
  }

  depends_on = [aws_cognito_user.additional]
}

resource "aws_cognito_user_group" "admin" {
  user_pool_id = aws_cognito_user_pool.main.id
  name         = "admin"
  description  = "Can switch the default cloud fixture (aws vs enterprise)."
}

resource "aws_cognito_user_group" "viewer" {
  user_pool_id = aws_cognito_user_pool.main.id
  name         = "viewer"
  description  = "Read-only dashboard, inventory, and findings."
}

resource "aws_cognito_user_in_group" "demo_admin" {
  user_pool_id = aws_cognito_user_pool.main.id
  group_name   = aws_cognito_user_group.admin.name
  username     = aws_cognito_user.demo.username
}

resource "aws_cognito_user_in_group" "viewers" {
  for_each = toset(concat(var.cognito_viewer_usernames, nonsensitive(keys(var.additional_cognito_users))))

  user_pool_id = aws_cognito_user_pool.main.id
  group_name   = aws_cognito_user_group.viewer.name
  username     = each.value

  depends_on = [aws_cognito_user.additional]
}