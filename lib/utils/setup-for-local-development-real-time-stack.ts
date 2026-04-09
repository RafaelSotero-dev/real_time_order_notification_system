import * as CDKModule from "aws-cdk-lib/core";
import * as EC2Module from "aws-cdk-lib/aws-ec2";
import * as ELBV2Module from "aws-cdk-lib/aws-elasticloadbalancingv2";
import * as IAMModule from "aws-cdk-lib/aws-iam";
import * as Target from "aws-cdk-lib/aws-elasticloadbalancingv2-targets";
import { userDataScript } from "./user-data";

export const setupForLocalDevelopmentRealTimeStack = (
  stack: CDKModule.Stack,
  vpc: EC2Module.Vpc,
  sg: EC2Module.SecurityGroup,
  EC2: typeof EC2Module,
  alb: ELBV2Module.ApplicationLoadBalancer,
  listener: ELBV2Module.ApplicationListener,
  IAM: typeof IAMModule,
  cdk: typeof CDKModule,
) => {
  const InstanceA = new EC2.Instance(stack, "app-real-time-instance-a", {
    instanceName: "app-real-time-instance-a",
    vpc,
    vpcSubnets: {
      subnetType: EC2.SubnetType.PUBLIC,
    },
    securityGroup: sg,
    instanceType: new EC2.InstanceType("t3.micro"),
    machineImage: EC2.MachineImage.genericLinux({
      // Imagem Ubuntu 22.04 LTS
      'us-east-1': 'ami-df5de72bdb3b'
    }),
    associatePublicIpAddress: true,
  });

  const InstanceB = new EC2.Instance(stack, "app-real-time-instance-b", {
    instanceName: "app-real-time-instance-b",
    vpc,
    vpcSubnets: {
      subnetType: EC2.SubnetType.PUBLIC,
    },
    securityGroup: sg,
    instanceType: new EC2.InstanceType("t3.micro"),
    machineImage: EC2.MachineImage.genericLinux({
      // Imagem Ubuntu 22.04 LTS
      'us-east-1': 'ami-df5de72bdb3b'
    }),
    associatePublicIpAddress: true,
  });

  InstanceA.role.addManagedPolicy(
    IAM.ManagedPolicy.fromAwsManagedPolicyName("AmazonSSMManagedInstanceCore"),
  );
  InstanceB.role.addManagedPolicy(
    IAM.ManagedPolicy.fromAwsManagedPolicyName("AmazonSSMManagedInstanceCore"),
  );

  InstanceA.role.addManagedPolicy(
    IAM.ManagedPolicy.fromAwsManagedPolicyName("CloudWatchAgentServerPolicy"),
  );
  InstanceA.role.addToPrincipalPolicy(
    new IAM.PolicyStatement({
      actions: [
        "logs:CreateLogGroup",
        "logs:CreateLogStream",
        "logs:PutLogEvents",
      ],
      resources: ["arn:aws:logs:*:*:*"],
    }),
  );

  InstanceB.role.addManagedPolicy(
    IAM.ManagedPolicy.fromAwsManagedPolicyName("CloudWatchAgentServerPolicy"),
  );
  InstanceB.role.addToPrincipalPolicy(
    new IAM.PolicyStatement({
      actions: [
        "logs:CreateLogGroup",
        "logs:CreateLogStream",
        "logs:PutLogEvents",
      ],
      resources: ["arn:aws:logs:*:*:*"],
    }),
  );

  InstanceA.addUserData(userDataScript(true, "InstanceA"));
  InstanceB.addUserData(userDataScript(true, "InstanceB"));

  alb.connections.allowTo(
    InstanceA,
    EC2.Port.tcp(3000),
    "Allow ALB to connect to Instance A",
  );
  
  alb.connections.allowTo(
    InstanceB,
    EC2.Port.tcp(3000),
    "Allow ALB to connect to Instance B",
  );

  listener.addTargets("app-real-time-targets", {
    targetGroupName: "app-real-time-targets",
    port: 3000,
    protocol: ELBV2Module.ApplicationProtocol.HTTP,
    targets: [
      new Target.InstanceTarget(InstanceA),
      new Target.InstanceTarget(InstanceB),
    ],
    healthCheck: {
      port: "3000",
      path: "/health",
    },
  });

  return {
    InstanceA,
    InstanceB
  }
};
