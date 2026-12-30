# Troubleshooting Guide

Common issues and solutions for the PCI-DSS-aligned payment platform reference architecture.

## Deployment Issues

### VPC Endpoint Creation Timeout

**Error:**
```
Resource handler returned message: "The VPC endpoint... is taking longer than expected"
```

**Solution:**
- VPC endpoints can take 5-10 minutes
- Increase CDK timeout or deploy in smaller batches

### WAF Association Failed

**Error:**
```
WAF WebACL cannot be associated with ALB in different region
```

**Solution:**
- Ensure WAF and ALB are in same region
- For CloudFront, use CLOUDFRONT scope

### Aurora Cross-Region Replication Failed

**Error:**
```
Cannot create DB cluster in secondary region
```

**Solutions:**
1. Verify Global Database feature is available in region
2. Check VPC CIDR doesn't overlap
3. Ensure same engine version in both regions

## Security Issues

### Secrets Manager Rotation Failing

**Symptoms:**
- Application connection errors after rotation window
- Lambda timeout errors in logs

**Diagnosis:**
```bash
# Check rotation Lambda permissions
aws lambda get-function-configuration \
  --function-name secrets-rotation-lambda \
  --query 'Role'

# Verify VPC access to Secrets Manager
aws ec2 describe-vpc-endpoints \
  --filters "Name=service-name,Values=com.amazonaws.us-east-1.secretsmanager"
```

**Common Causes:**
1. Lambda VPC configuration missing Secrets Manager endpoint
2. Security group blocking Lambda to RDS
3. IAM role missing `secretsmanager:PutSecretValue`

### WAF Blocking Legitimate Traffic

**Symptoms:**
- Customer complaints about 403 errors
- WAF rate limit exceeded

**Diagnosis:**
```bash
aws wafv2 get-sampled-requests \
  --web-acl-arn WAF_ARN \
  --scope REGIONAL \
  --rule-metric-name ALL \
  --time-window StartTime=$(date -u -d '10 minutes ago' +%s),EndTime=$(date -u +%s) \
  --max-items 100
```

**Solutions:**
1. Add IP to allowed list (temporarily)
2. Increase rate limit threshold
3. Review and refine rule conditions

### VPC Endpoint Access Denied

**Error:**
```
AccessDeniedException: User is not authorized to access ECR via VPC endpoint
```

**Solutions:**
1. Check VPC endpoint policy allows the IAM principal
2. Verify security group allows HTTPS (443) from task
3. Add explicit deny check in endpoint policy

## Database Issues

### SSL/TLS Connection Required

**Error:**
```
FATAL: no pg_hba.conf entry for host... SSL off
```

**Solution:**
Application connection string must include SSL:
```
postgresql://user:pass@host:5432/db?sslmode=verify-full&sslrootcert=/path/to/rds-ca-bundle.pem
```

### Aurora Failover During High Load

**Symptoms:**
- Brief connection drops
- Application errors during failover

**Solutions:**
1. Use RDS Proxy for connection pooling
2. Implement connection retry logic
3. Set appropriate connection timeout

### Point-in-Time Recovery Failed

**Error:**
```
Cannot restore to specified time - exceeds retention period
```

**Solution:**
- Check backup retention period (default: 30 days)
- Use automated snapshots for longer retention

## Networking Issues

### NAT Gateway Throttling

**Symptoms:**
- Intermittent connection timeouts to external services
- CloudWatch shows NAT Gateway ErrorPortAllocation

**Solutions:**
1. Add more NAT Gateways (1 per AZ)
2. Reduce outbound connections (connection pooling)
3. Review if traffic can use VPC endpoints instead

### Security Group Rule Limit

**Error:**
```
The maximum number of rules per security group has been reached
```

**Solutions:**
1. Consolidate rules using CIDR ranges
2. Use prefix lists for AWS services
3. Create additional security groups

### VPC Peering / Endpoint Connectivity

**Symptoms:**
- Cannot reach services via VPC endpoints
- DNS resolution failing for endpoint

**Diagnosis:**
```bash
# Check VPC endpoint DNS
aws ec2 describe-vpc-endpoints \
  --vpc-endpoint-ids VPCE_ID \
  --query 'VpcEndpoints[0].DnsEntries'

# Verify private DNS enabled
aws ec2 describe-vpc-endpoints \
  --vpc-endpoint-ids VPCE_ID \
  --query 'VpcEndpoints[0].PrivateDnsEnabled'
```

## Container Issues

### Graviton2 Image Compatibility

**Error:**
```
exec format error
```

**Cause:** x86 image deployed to ARM64 Fargate

**Solution:**
Build multi-architecture image:
```bash
docker buildx build --platform linux/amd64,linux/arm64 -t myimage:latest .
```

### Container Health Check Failing

**Symptoms:**
- Tasks continuously restarting
- Target group shows unhealthy

**Diagnosis:**
```bash
# Check task logs
aws logs filter-log-events \
  --log-group-name /ecs/payment-service \
  --start-time $(date -u -d '30 minutes ago' +%s000)

# Check health check configuration
aws elbv2 describe-target-groups \
  --target-group-arns TG_ARN \
  --query 'TargetGroups[0].{path:HealthCheckPath,interval:HealthCheckIntervalSeconds,timeout:HealthCheckTimeoutSeconds}'
```

**Solutions:**
1. Increase health check timeout
2. Increase health check grace period
3. Fix application startup issues

### Memory/CPU Throttling

**Symptoms:**
- Slow response times
- OOMKilled in task stopped reason

**Diagnosis:**
```bash
# Check Container Insights metrics
aws cloudwatch get-metric-statistics \
  --namespace ECS/ContainerInsights \
  --metric-name MemoryUtilized \
  --dimensions Name=TaskDefinitionFamily,Value=payment-task \
  --start-time $(date -u -d '1 hour ago' +%Y-%m-%dT%H:%M:%SZ) \
  --end-time $(date -u +%Y-%m-%dT%H:%M:%SZ) \
  --period 300 \
  --statistics Average
```

**Solutions:**
1. Increase task memory/CPU limits
2. Optimize application memory usage
3. Scale horizontally

## Observability Issues

### Container Insights Not Collecting

**Symptoms:**
- Empty dashboards
- Missing metrics

**Diagnosis:**
```bash
# Verify cluster setting
aws ecs describe-clusters \
  --clusters payment-cluster-primary \
  --query 'clusters[0].settings'
```

**Solutions:**
1. Enable Container Insights on cluster
2. Verify task role has CloudWatch permissions
3. Check CloudWatch agent sidecar (if custom)

### CloudWatch Alarms Not Triggering

**Symptoms:**
- Known issues not generating alerts
- Alarms stuck in INSUFFICIENT_DATA

**Solutions:**
1. Verify metric exists and is publishing
2. Check alarm evaluation period matches metric period
3. Verify SNS topic and subscription

## Getting Help

1. Check AWS Service Health Dashboard
2. Review CloudWatch Logs and Container Insights
3. Contact AWS Support for infrastructure issues
4. Open GitHub issue for code problems
