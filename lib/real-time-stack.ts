import { Stack, StackProps } from "aws-cdk-lib";
import { Construct } from "constructs";
import * as EC2 from "aws-cdk-lib/aws-ec2";
import * as ELBV2 from "aws-cdk-lib/aws-elasticloadbalancingv2";
import * as AUTOSCALING from "aws-cdk-lib/aws-autoscaling";

export class RealTimeStack extends Stack {
  public readonly loadBalancerDnsName: string;

  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);

    const vpc = new EC2.Vpc(this, "app-real-time-vpc", {
      vpcName: "app-real-time-vpc",
      maxAzs: 2,
    });

    const sg = new EC2.SecurityGroup(this, "app-real-time-sg", {
      securityGroupName: "app-real-time-sg",
      vpc,
      allowAllOutbound: true,
    });

    sg.addIngressRule(
      EC2.Peer.anyIpv4(),
      EC2.Port.tcp(3000),
      "Allow HTTP traffic from anywhere",
    );

    const alb = new ELBV2.ApplicationLoadBalancer(this, "app-real-time-alb", {
      loadBalancerName: "app-real-time-alb",
      vpc,
      internetFacing: true,
    });

    const listener = alb.addListener("app-real-time-listener", {
      port: 80,
      open: true,
    });

    const autoScalingGroup = new AUTOSCALING.AutoScalingGroup(
      this,
      "app-real-time-asg",
      {
        autoScalingGroupName: "app-real-time-asg",
        vpc,
        minCapacity: 2,
        maxCapacity: 4,
        desiredCapacity: 2,
        instanceType: new EC2.InstanceType("t3.micro"),
        machineImage: EC2.MachineImage.latestAmazonLinux2(),
        securityGroup: sg,
      },
    );

    autoScalingGroup.addUserData(
      `#!/bin/bash
    export ALB_DNS_NAME=${process.env.FRONTENDURL || "http://host.docker.internal:3000"}
    export PORT=3000
    `,
    );

    listener.addTargets("app-real-time-targets", {
      targetGroupName: "app-real-time-targets",
      port: 3000,
      targets: [autoScalingGroup],
      healthCheck: {
        path: "/health",
        port: "3000",
      },
    });

    this.loadBalancerDnsName = alb.loadBalancerDnsName;
  }
}
