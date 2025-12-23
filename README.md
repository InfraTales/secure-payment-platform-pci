# Secure Payment Platform - PCI-DSS Compliant

Production-grade PCI-DSS compliant payment processing infrastructure with AWS WAF protection, multi-region disaster recovery, VPC isolation, and automated credential rotation.

## Architecture Overview

```mermaid
graph TB
    subgraph "Internet"
        Users[("Payment Clients")]
    end

    subgraph Primary["Primary Region (us-east-1)"]
        subgraph PublicSubnets["Public Subnets"]
            ALB1[Application Load Balancer]
            WAF1[AWS WAF<br/>Rate Limiting]
            NAT1[NAT Gateway]
        end

        subgraph PrivateSubnets["Private Subnets (3 AZs)"]
            ECS1["ECS Fargate<br/>(Graviton2 ARM64)"]
            Aurora1[("Aurora PostgreSQL<br/>Multi-AZ")]
        end

        subgraph VPCEndpoints["VPC Endpoints"]
            VPCE1["PrivateLink<br/>(Secrets, ECR, S3)"]
        end

        R53_1[Route 53 Health Check]
        SM1[Secrets Manager<br/>30-day Rotation]
    end

    subgraph DR["DR Region (eu-west-1)"]
        subgraph DRPublic["Public Subnets"]
            ALB2[Application Load Balancer]
            WAF2[AWS WAF]
            NAT2[NAT Gateway]
        end

        subgraph DRPrivate["Private Subnets"]
            ECS2["ECS Fargate<br/>(Graviton2 ARM64)"]
            Aurora2[("Aurora PostgreSQL<br/>Read Replica")]
        end

        R53_2[Route 53 Health Check]
    end

    subgraph Observability["Observability"]
        CWInsights[Container Insights]
        Alarms[5xx Alarm<br/>> 1% = Rollback]
    end

    Users --> WAF1 --> ALB1
    Users -.->|Failover| WAF2 --> ALB2
    ALB1 --> ECS1
    ALB2 --> ECS2
    ECS1 --> Aurora1
    ECS1 --> VPCE1
    ECS2 --> Aurora2
    Aurora1 -.->|Replication| Aurora2
    R53_1 --> ALB1
    R53_2 --> ALB2
    SM1 --> Aurora1
    ECS1 --> CWInsights --> Alarms
```

## Key Features

- **PCI-DSS Compliance**: Strict network isolation, encrypted connections, audit logging
- **AWS WAF**: Rate-based rules for payment API protection
- **Multi-Region DR**: Active-passive with Route 53 failover
- **Graviton2 (ARM64)**: 40% better price-performance
- **VPC Isolation**: 3 AZs, private subnets, VPC endpoints
- **Secrets Rotation**: Automatic 30-day credential rotation
- **Auto-Rollback**: 5xx rate > 1% triggers rollback

## Quick Start

```bash
# Install dependencies
npm install

# Deploy primary region
npm run deploy:primary

# Deploy DR region
npm run deploy:dr
```

## Cost Estimate

| Component | Monthly Cost (USD) | Monthly Cost (INR) |
|-----------|-------------------|-------------------|
| ECS Fargate (Graviton2) | ~$120 | ~10,000 |
| Aurora PostgreSQL | ~$200 | ~16,750 |
| ALB (2 regions) | ~$50 | ~4,200 |
| WAF | ~$30 | ~2,500 |
| NAT Gateway | ~$90 | ~7,500 |
| VPC Endpoints | ~$25 | ~2,100 |
| Route 53 | ~$5 | ~420 |
| Secrets Manager | ~$2 | ~170 |
| **Total** | **~$522** | **~43,600** |

## PCI-DSS Controls Implemented

| Requirement | Implementation |
|-------------|----------------|
| 1.3 Network Segmentation | VPC with isolated subnets per tier |
| 2.3 Secure Communications | TLS everywhere, VPC endpoints |
| 3.4 Encryption at Rest | Aurora encryption, S3 encryption |
| 6.5 Rate Limiting | WAF rate-based rules |
| 8.2 Credential Management | Secrets Manager with rotation |
| 10.2 Audit Logging | CloudTrail, CloudWatch Logs |

## Trade-offs

| Decision | Benefit | Cost |
|----------|---------|------|
| Graviton2 ARM64 | 40% cost savings | ARM container images required |
| VPC Endpoints | No public internet exposure | Per-endpoint hourly charges |
| Multi-AZ Aurora | Automatic failover, durability | 2x compute cost |
| WAF rate limiting | DDoS protection | Per-request charges at scale |

## Limitations

- Requires ARM64-compatible container images
- VPC Endpoints add per-hour charges
- Cross-region failover requires DNS propagation
- Secrets rotation may cause brief connection drops

## Documentation

- [Cost Analysis](docs/cost.md)
- [Operations Runbook](docs/runbook.md)
- [Troubleshooting](docs/troubleshooting.md)

## License

MIT License - see [LICENSE](LICENSE) for details.

---

*Built with AWS CDK. Part of the [InfraTales](https://github.com/InfraTales) collection.*
