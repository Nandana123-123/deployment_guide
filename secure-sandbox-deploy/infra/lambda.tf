data "archive_file" "api_zip" {
  type        = "zip"
  source_dir  = "${path.module}/../lambda/api"
  output_path = "${path.module}/../lambda/api.zip"
  excludes    = ["data", "data/**"]
}

resource "aws_iam_role" "api_lambda" {
  name = "${local.prefix}-api-lambda"

  permissions_boundary = var.permissions_boundary_arn

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect = "Allow"
      Principal = {
        Service = "lambda.amazonaws.com"
      }
      Action = "sts:AssumeRole"
    }]
  })

  tags = {
    owner = var.owner
  }
}

resource "aws_iam_role_policy" "api_lambda" {
  name = "${local.prefix}-api-data-read"
  role = aws_iam_role.api_lambda.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid    = "ReadSnapshot"
        Effect = "Allow"
        Action = [
          "s3:GetObject",
          "s3:ListBucket",
        ]
        Resource = [
          aws_s3_bucket.data.arn,
          "${aws_s3_bucket.data.arn}/api/*",
        ]
      },
      {
        Sid    = "WriteActiveFixture"
        Effect = "Allow"
        Action = ["s3:PutObject"]
        Resource = "${aws_s3_bucket.data.arn}/api/active_fixture.json"
      },
      {
        Sid    = "Logs"
        Effect = "Allow"
        Action = [
          "logs:CreateLogGroup",
          "logs:CreateLogStream",
          "logs:PutLogEvents",
        ]
        Resource = "arn:aws:logs:${var.region}:${var.account_id}:log-group:/aws/lambda/${local.prefix}-api:*"
      },
      {
        Sid    = "SecurityEvents"
        Effect = "Allow"
        Action = [
          "dynamodb:PutItem",
          "dynamodb:Query",
          "dynamodb:UpdateItem",
          "dynamodb:GetItem",
        ]
        Resource = aws_dynamodb_table.security_events.arn
      },
      {
        Sid    = "CloudWatchMetricsRead"
        Effect = "Allow"
        Action = ["cloudwatch:GetMetricStatistics"]
        Resource = "*"
      },
    ]
  })
}

resource "aws_cloudwatch_log_group" "api_lambda" {
  name              = "/aws/lambda/${local.prefix}-api"
  retention_in_days = var.log_retention_days
}

resource "aws_lambda_function" "api" {
  function_name = "${local.prefix}-api"
  role          = aws_iam_role.api_lambda.arn
  handler       = "handler.handler"
  runtime       = "python3.12"
  timeout       = 60
  memory_size   = 1024

  filename         = data.archive_file.api_zip.output_path
  source_code_hash = data.archive_file.api_zip.output_base64sha256

  environment {
    variables = {
      DATA_BUCKET           = aws_s3_bucket.data.id
      SNAPSHOTS_PREFIX      = "api/snapshots"
      ACTIVE_FIXTURE_KEY    = "api/active_fixture.json"
      LOG_LEVEL             = "INFO"
      SYNTHETIC_NOTICE      = "synthetic-fixture-data-only"
      ORIGIN_VERIFY_SECRET     = random_password.origin_verify.result
      ADMIN_USERNAMES          = aws_cognito_user.demo.username
      CSRF_HMAC_SECRET         = random_password.csrf_hmac.result
      SECURITY_EVENTS_TABLE    = aws_dynamodb_table.security_events.name
      SECURITY_EVENTS_TTL_DAYS = "90"
      API_GATEWAY_ID           = aws_apigatewayv2_api.http.id
      LAMBDA_FUNCTION_NAME     = "${local.prefix}-api"
      WAF_WEB_ACL_NAME           = var.enable_waf ? aws_wafv2_web_acl.cf[0].name : ""
      WAF_ENABLED                = var.enable_waf ? "true" : "false"
      GEO_RESTRICTION_ENABLED    = length(var.geo_country_codes) > 0 ? "true" : "false"
      API_RATE_LIMIT_PER_MINUTE      = "120"
      COGNITO_ADVANCED_SECURITY      = var.enable_cognito_advanced_security ? "true" : "false"
    }
  }

  reserved_concurrent_executions = var.lambda_reserved_concurrency > 0 ? var.lambda_reserved_concurrency : null

  depends_on = [aws_cloudwatch_log_group.api_lambda]
}