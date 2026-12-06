# Cheap audit trail: S3 server access logs (lifecycle keeps storage tiny).

resource "aws_s3_bucket" "logs" {
  count         = var.enable_s3_access_logging ? 1 : 0
  bucket        = "${local.prefix}-logs"
  force_destroy = true
}

resource "aws_s3_bucket_public_access_block" "logs" {
  count                   = var.enable_s3_access_logging ? 1 : 0
  bucket                  = aws_s3_bucket.logs[0].id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "logs" {
  count  = var.enable_s3_access_logging ? 1 : 0
  bucket = aws_s3_bucket.logs[0].id
  rule {
    object_ownership = "BucketOwnerPreferred"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "logs" {
  count  = var.enable_s3_access_logging ? 1 : 0
  bucket = aws_s3_bucket.logs[0].id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "logs" {
  count  = var.enable_s3_access_logging ? 1 : 0
  bucket = aws_s3_bucket.logs[0].id
  rule {
    id     = "expire-log-objects"
    status = "Enabled"
    filter {}
    expiration {
      days = 14
    }
  }
}

data "aws_iam_policy_document" "logs_delivery" {
  count = var.enable_s3_access_logging ? 1 : 0

  statement {
    sid    = "AllowS3LogDelivery"
    effect = "Allow"
    principals {
      type        = "Service"
      identifiers = ["logging.s3.amazonaws.com"]
    }
    actions   = ["s3:PutObject"]
    resources = ["${aws_s3_bucket.logs[0].arn}/*"]
    condition {
      test     = "StringEquals"
      variable = "aws:SourceAccount"
      values   = [var.account_id]
    }
    condition {
      test     = "ArnLike"
      variable = "aws:SourceArn"
      values = [
        aws_s3_bucket.data.arn,
        aws_s3_bucket.ui.arn,
      ]
    }
  }
}

resource "aws_s3_bucket_policy" "logs" {
  count  = var.enable_s3_access_logging ? 1 : 0
  bucket = aws_s3_bucket.logs[0].id
  policy = data.aws_iam_policy_document.logs_delivery[0].json
}

resource "aws_s3_bucket_logging" "data" {
  count         = var.enable_s3_access_logging ? 1 : 0
  bucket        = aws_s3_bucket.data.id
  target_bucket = aws_s3_bucket.logs[0].id
  target_prefix = "data-access/"
}

resource "aws_s3_bucket_logging" "ui" {
  count         = var.enable_s3_access_logging ? 1 : 0
  bucket        = aws_s3_bucket.ui.id
  target_bucket = aws_s3_bucket.logs[0].id
  target_prefix = "ui-access/"
}