

pipeline {
    agent any

    environment {
        IMAGE_NAME = 'library-management'
        IMAGE_TAG = "${BUILD_NUMBER}"
    }

    stages {
        stage('Install Dependencies') {
            steps {
                bat 'npm ci'
            }
        }

        stage('Run Automated Tests') {
            steps {
                bat 'npm test'
            }
        }

        stage('Build Verification') {
            steps {
                bat 'node --check server.js'
                bat 'echo Application build verification successful'
            }
        }

        stage('Build Docker Image') {
            steps {
                bat 'docker build -t %IMAGE_NAME%:%IMAGE_TAG% .'
                bat 'docker images %IMAGE_NAME%'
            }
        }
    }

    post {
        success {
            echo 'Library Management Pipeline completed successfully!'
        }
        failure {
            echo 'Library Management Pipeline failed!'
        }
        always {
            echo 'Jenkins pipeline execution finished.'
        }
    }
}
