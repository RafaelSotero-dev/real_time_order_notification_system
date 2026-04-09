#!/usr/bin/env node
import * as dotenv from "dotenv";
import * as cdk from "aws-cdk-lib/core";
import { CdkStack } from "../lib/cdk-stack";
import { RealTimeStack } from "../lib/real-time-stack";

dotenv.config();

console.log("ISLOCAL:", process.env.ISLOCAL);

const isLocal = process.env.ISLOCAL === "true" || false;

const app = new cdk.App();

const realTimeStack = new RealTimeStack(app, "RealTimeStack", {
  isLocal,
});

const mainStack = new CdkStack(app, "CdkStack", {
  isLocal,
  loadBalancerDnsName: realTimeStack.loadBalancerDnsName,
  snsTopic: realTimeStack.snsTopic
});

mainStack.addDependency(realTimeStack)

