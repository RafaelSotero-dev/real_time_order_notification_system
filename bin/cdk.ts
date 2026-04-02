#!/usr/bin/env node
import * as cdk from "aws-cdk-lib/core";
import { CdkStack } from "../lib/cdk-stack";
import { RealTimeStack } from "../lib/real-time-stack";

const app = new cdk.App();

const realTimeStack = new RealTimeStack(app, "RealTimeStack");

new CdkStack(app, "CdkStack", {
  loadBalancerDnsName: realTimeStack.loadBalancerDnsName,
});
