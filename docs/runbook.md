# Operations Runbook

Operational procedures for the PCI-DSS-aligned payment platform reference architecture.

## Daily Operations

### Health Check Verification

```bash
# Check Route 53 health status
aws route53 get-health-check-status --health-check-id PRIMARY_HC_ID

# Verify primary region ECS service
aws ecs describe-services \
  --cluster payment-cluster-primary \
  --services payment-service \
  --query 'services[0].{desired:desiredCount,running:runningCount,healthy:healthCheckGracePeriodSeconds}'

# Check WAF blocked requests (last hour)
aws wafv2 get-sampled-requests \
  --web-acl-arn WAF_ACL_ARN \
  --rule-metric-name RateLimitRule \
  --scope REGIONAL \
  --time-window StartTime=$(date -u -d '1 hour ago' +%s),EndTime=$(date -u +%s) \
  --max-items 10
```

### Secrets Rotation Status

```bash
# Check rotation status
aws secretsmanager describe-secret \
  --secret-id payment-db-credentials \
  --query '{rotation:RotationEnabled,lastRotated:LastRotatedDate,nextRotation:NextRotationDate}'

# Verify rotation Lambda executed
aws logs filter-log-events \
  --log-group-name /aws/lambda/secrets-rotation \
  --start-time $(date -u -d '24 hours ago' +%s000) \
  --filter-pattern "SUCCESS"
```

## Incident Response

### Scenario 1: WAF Rate Limit Triggered

**Symptoms:**
- 429 responses from ALB
- WAF metrics show blocked requests

**Response:**

1. **Verify legitimate traffic spike**
   ```bash
   aws wafv2 get-sampled-requests \
     --web-acl-arn WAF_ACL_ARN \
     --rule-metric-name RateLimitRule \
     --scope REGIONAL \
     --time-window StartTime=$(date -u -d '5 minutes ago' +%s),EndTime=$(date -u +%s) \
     --max-items 50
   ```

2. **If legitimate - temporarily increase limit**
   ```bash
   aws wafv2 update-web-acl \
     --name payment-waf \
     --scope REGIONAL \
     --id WAF_ID \
     --lock-token LOCK_TOKEN \
     --rules '[{"Name":"RateLimit","Priority":1,"Statement":{"RateBasedStatement":{"Limit":5000,"AggregateKeyType":"IP"}},...}]'
   ```

3. **If attack - add IP block rule**
   ```bash
   aws wafv2 create-ip-set \
     --name blocked-ips \
     --scope REGIONAL \
     --ip-address-version IPV4 \
     --addresses "1.2.3.4/32"
   ```

### Scenario 2: 5xx Rate Exceeds 1% (Auto-Rollback)

**Symptoms:**
- CloudWatch alarm: HTTP5xxRate > 1%
- Blue-green rollback triggered

**Verification:**

```bash
# Check alarm state
aws cloudwatch describe-alarm-history \
  --alarm-name payment-5xx-alarm \
  --history-item-type StateUpdate \
  --start-date $(date -u -d '1 hour ago' +%Y-%m-%dT%H:%M:%SZ)

# Verify rollback completed
aws ecs describe-services \
  --cluster payment-cluster-primary \
  --services payment-service \
  --query 'services[0].deployments'

# Check which target group is active
aws elbv2 describe-target-health --target-group-arn BLUE_TG_ARN
aws elbv2 describe-target-health --target-group-arn GREEN_TG_ARN
```

**Root cause analysis:**
1. Check CloudWatch Logs for error patterns
2. Review Container Insights for resource exhaustion
3. Check database connection metrics

### Scenario 3: Database Credentials Rotation Failure

**Symptoms:**
- Application database connection errors
- Secrets Manager rotation Lambda failed

**Response:**

1. **Check rotation Lambda logs**
   ```bash
   aws logs filter-log-events \
     --log-group-name /aws/lambda/secrets-rotation \
     --filter-pattern "ERROR"
   ```

2. **Manual credential verification**
   ```bash
   # Get current secret
   aws secretsmanager get-secret-value \
     --secret-id payment-db-credentials \
     --query 'SecretString'

   # Test connection (from bastion)
   psql "host=aurora-endpoint user=admin dbname=payments sslmode=verify-full"
   ```

3. **Force immediate rotation if needed**
   ```bash
   aws secretsmanager rotate-secret \
     --secret-id payment-db-credentials
   ```

### Scenario 4: DR Failover Required

**Manual failover to eu-west-1:**

1. **Verify DR region health**
   ```bash
   aws ecs describe-services \
     --cluster payment-cluster-dr \
     --services payment-service \
     --region eu-west-1
   ```

2. **Promote Aurora replica**
   ```bash
   aws rds failover-global-cluster \
     --global-cluster-identifier payment-global-cluster \
     --target-db-cluster-identifier payment-cluster-dr
   ```

3. **Update Route 53 to force DR**
   ```bash
   aws route53 update-health-check \
     --health-check-id PRIMARY_HC_ID \
     --disabled
   ```

4. **Verify DNS propagation**
   ```bash
   dig payment-api.example.com +short
   ```

## Maintenance Procedures

### Blue-Green Deployment

```bash
# 1. Build and push new image
aws ecr get-login-password | docker login --username AWS --password-stdin ECR_URI
docker build -t payment-service:v2 .
docker push ECR_URI:v2

# 2. Update task definition
aws ecs register-task-definition --cli-input-json file://task-def-v2.json

# 3. Shift traffic to green (10% -> 50% -> 100%)
aws elbv2 modify-rule \
  --rule-arn LISTENER_RULE_ARN \
  --actions '[{"Type":"forward","ForwardConfig":{"TargetGroups":[{"TargetGroupArn":"BLUE_TG","Weight":90},{"TargetGroupArn":"GREEN_TG","Weight":10}]}}]'

# 4. Monitor for 5 minutes, then increase
# 5. Full cutover or rollback based on metrics
```

### Security Patching

1. **Scan for vulnerabilities**
   ```bash
   aws ecr describe-image-scan-findings \
     --repository-name payment-service \
     --image-id imageTag=latest
   ```

2. **Apply patches during maintenance window**
   - Update base image
   - Rebuild and push
   - Blue-green deployment

### PCI-DSS Audit Preparation

Collect evidence:
```bash
# Network segmentation evidence
aws ec2 describe-security-groups --filters "Name=tag:PCI,Values=true"

# Encryption evidence
aws rds describe-db-clusters --query 'DBClusters[*].{cluster:DBClusterIdentifier,encrypted:StorageEncrypted}'

# Access logging evidence
aws s3api get-bucket-logging --bucket access-logs-bucket

# Credential rotation evidence
aws secretsmanager list-secret-version-ids --secret-id payment-db-credentials
```

## Contacts

| Role | Contact | Escalation |
|------|---------|------------|
| Security On-call | security-oncall@company.com | Immediate for WAF events |
| Platform Team | platform@company.com | Infrastructure issues |
| DBA Team | dba@company.com | Database issues |
| Compliance | compliance@company.com | Audit requests |
