# Cost Analysis

Detailed cost breakdown for the PCI-DSS-aligned payment platform reference architecture.

## Monthly Cost Estimate

### Production Environment (Multi-Region)

| Service | Configuration | Monthly USD | Monthly INR |
|---------|--------------|-------------|-------------|
| **ECS Fargate (Primary)** | | | |
| - Graviton2 tasks | 4x 1vCPU/2GB ARM64 | $80 | 6,700 |
| - Container Insights | Metrics collection | $15 | 1,250 |
| **ECS Fargate (DR)** | | | |
| - Standby tasks | 2x 1vCPU/2GB ARM64 | $40 | 3,350 |
| **Aurora PostgreSQL** | | | |
| - Primary (Multi-AZ) | db.r6g.large | $250 | 20,900 |
| - DR Read Replica | db.r6g.large | $125 | 10,450 |
| - Storage | 100GB | $10 | 840 |
| **Application Load Balancer** | | | |
| - Primary region | Hourly + LCU | $25 | 2,100 |
| - DR region | Hourly + LCU | $25 | 2,100 |
| **AWS WAF** | | | |
| - Web ACL (2 regions) | Rules + requests | $30 | 2,500 |
| **NAT Gateway** | | | |
| - Primary (3 AZs) | Hourly + data | $100 | 8,400 |
| - DR (3 AZs) | Hourly + data | $100 | 8,400 |
| **VPC Endpoints** | | | |
| - ECR, Secrets, Logs | Per endpoint/hour | $40 | 3,350 |
| **Route 53** | | | |
| - Hosted zone | 1 zone | $0.50 | 42 |
| - Health checks | 4 endpoints | $8 | 670 |
| - DNS queries | 5M queries | $2 | 170 |
| **Secrets Manager** | | | |
| - Secrets (4) | With rotation | $3 | 250 |
| **CloudWatch** | | | |
| - Logs (50GB) | Ingestion + storage | $30 | 2,500 |
| - Alarms | 15 alarms | $2 | 170 |
| | | | |
| **Total** | | **~$886** | **~74,150** |

### Development Environment (Single Region)

| Service | Configuration | Monthly USD | Monthly INR |
|---------|--------------|-------------|-------------|
| ECS Fargate | 2x 0.5vCPU/1GB | $30 | 2,500 |
| Aurora | db.t4g.medium (single) | $60 | 5,000 |
| ALB | Minimal traffic | $20 | 1,675 |
| WAF | Minimal requests | $10 | 840 |
| NAT Gateway | Single AZ | $35 | 2,900 |
| VPC Endpoints | 3 endpoints | $25 | 2,100 |
| **Total** | | **~$180** | **~15,000** |

## Cost Optimization Strategies

### 1. Graviton2 (ARM64) Savings

Already implemented. On the per-vCPU rates quoted below that is about 20% lower than x86, not 40% (an earlier version of this doc claimed ~40%; the arithmetic on its own numbers does not support that):
```
x86 1vCPU: $0.04048/hour
ARM64 1vCPU: $0.03238/hour
Monthly savings per 1-vCPU task at 730 hours: ~$5.91
```

### 2. Reserved Instances for Aurora

| Commitment | Primary Savings | DR Savings |
|------------|-----------------|------------|
| 1-year partial upfront | 30% | 30% |
| 3-year all upfront | 55% | 55% |

Potential annual savings: ~$1,500 on Aurora alone

### 3. NAT Gateway Optimization

Options to reduce NAT costs:
1. **NAT Instance** (self-managed): ~$15/month vs $100
2. **Single NAT Gateway**: Reduced HA but 66% savings
3. **VPC Gateway Endpoints for S3**: Already implemented

### 4. VPC Endpoint Consolidation

Consider interface endpoints only for:
- Secrets Manager (required for rotation)
- ECR (required for image pulls)

Use VPC Gateway Endpoints for:
- S3 (free)
- DynamoDB (if used, free)

### 5. WAF Rule Optimization

```
Current: 5 managed rules + 1 custom = ~$30/month
Optimized: 3 targeted rules = ~$15/month
```

### 6. DR Region Cost Reduction

For non-critical workloads:
- Use smaller Aurora instance (db.t4g.medium)
- Reduce ECS to 1 task
- Disable Container Insights
- Potential savings: ~$150/month

## PCI-DSS Compliance Costs

Additional costs for compliance:

| Requirement | AWS Service | Monthly Cost |
|-------------|-------------|--------------|
| Audit logging | CloudTrail | $10 |
| Config management | AWS Config | $25 |
| Vulnerability scanning | Inspector | $15 |
| Encryption keys | KMS | $5 |
| **Compliance Total** | | **~$55** |

## Cost Monitoring

### CloudWatch Budget Alarm

```typescript
new budgets.CfnBudget(this, 'PaymentPlatformBudget', {
  budget: {
    budgetType: 'COST',
    timeUnit: 'MONTHLY',
    budgetLimit: { amount: 1000, unit: 'USD' },
  },
});
```

### Cost Allocation Tags

Ensure all resources have:
- `Environment`: prod/staging/dev
- `Service`: payment-platform
- `CostCenter`: fintech-infrastructure
- `Compliance`: pci-dss

## ROI Analysis

For payment processing:
- Average transaction value: $500
- Transactions per month: 100,000
- Gross transaction volume: $50,000,000

Infrastructure cost as % of GMV: 0.0018%
Industry benchmark: 0.01-0.05%

**Cost efficiency: 5-25x better than industry average**
