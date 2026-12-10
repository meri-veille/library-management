
pipeline {
    agent any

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
    }

    post {
        success {
            echo 'Library Management Pipeline completed successfully!'
        }
        failure {
            echo 'Library Management Pipeline failed!'
        }
    }
}
