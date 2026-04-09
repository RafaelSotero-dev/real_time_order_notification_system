import * as dotenv from "dotenv";
dotenv.config();

export const userDataScript = (isLocal = true, instanceName?: string) => `#!/bin/bash
    exec > /var/log/user-data.log 2>&1
    set -ex

    echo "===== STARTING USER DATA ====="
    date

    # Atualiza pacotes
    ${isLocal ? "apt update -y" : "yum update -y"}

    # Instala dependências
    ${isLocal ? "apt install -y git python3 wget curl" : "yum install -y git amazon-cloudwatch-agent python3 wget curl"}

    curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
    ${isLocal ? "apt install -y nodejs" : "yum install -y nodejs"}

    # Cria pasta de logs da aplicação
    mkdir -p /var/log/realtime

    ${isLocal === false ? `echo "===== CREATING CLOUDWATCH CONFIG ====="

    mkdir -p /opt/aws/amazon-cloudwatch-agent/etc

    cat <<EOF > /opt/aws/amazon-cloudwatch-agent/etc/amazon-cloudwatch-agent.json
    {
    "logs": {
      "logs_collected": {
        "files": {
          "collect_list": [
            {
              "file_path": "/var/log/user-data.log",
              "log_group_name": "poc-realtime-userdata",
              "log_stream_name": "{instance_id}"
            },
            {
              "file_path": "/var/log/realtime/out.log",
              "log_group_name": "poc-realtime-app-out",
              "log_stream_name": "{instance_id}"
            },
            {
              "file_path": "/var/log/realtime/error.log",
              "log_group_name": "poc-realtime-app-error",
              "log_stream_name": "{instance_id}"
            }
          ]
        }
      }
    }
    }
    EOF

    echo "===== STARTING CLOUDWATCH AGENT ====="

    /opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl \
    -a fetch-config \
    -m ec2 \
    -c file:/opt/aws/amazon-cloudwatch-agent/etc/amazon-cloudwatch-agent.json \
    -s` : "echo 'Cloudwatch agent not installed'"}
    
    # Install Node.js and npm and git
    echo "===== INSTALLING APPLICATION DEPENDENCIES ====="
    npm install -g pm2

    # Clone the repository and navigate to the app directory
    echo "===== CLONING APPLICATION REPOSITORY ====="
    rm -rf real_time_notification_server
    git clone https://github.com/RafaelSotero-dev/real_time_notification_server.git
    cd real_time_notification_server

    # Criando arquivo .env e setando as variáveis de ambiente
    echo "===== CREATING .ENV FILE ====="
    echo "FRONTENDURL=${process.env.FRONTENDURL || "http://host.docker.internal:3000"}" > .env
    echo "PORT=${process.env.PORT || 3000}" >> .env
    ${instanceName && `echo "INSTANCE_NAME=${instanceName}" >> .env`}

    # Install dependencies and start the server
    echo "===== STARTING APPLICATION ====="
    npm install
    ${isLocal === false ? 'pm2-runtime start ecosystem.config.cjs --env "production"' : 'echo "DEVELOPMENT"'}
    `;
