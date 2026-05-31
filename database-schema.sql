-- IT Helpdesk Dashboard MySQL Database Schema
-- Created for migration from browser storage to MySQL

CREATE DATABASE IF NOT EXISTS ithelpdesk CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE ithelpdesk;

-- Users table for authentication and user management
CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('admin', 'user', 'engineer') NOT NULL DEFAULT 'user',
    name VARCHAR(255) NOT NULL,
    display_name VARCHAR(255),
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    last_login TIMESTAMP NULL,
    
    INDEX idx_email (email),
    INDEX idx_role (role),
    INDEX idx_active (is_active)
);

-- IT Engineers table (extends users with engineer-specific info)
CREATE TABLE it_engineers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT UNIQUE,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    role VARCHAR(100) NOT NULL DEFAULT 'IT Engineer',
    is_active BOOLEAN DEFAULT TRUE,
    display_name VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_email (email),
    INDEX idx_active (is_active)
);

-- Tickets table for helpdesk tickets
CREATE TABLE tickets (
    id VARCHAR(50) PRIMARY KEY, -- Ticket ID like "TKT-2024-001"
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    status ENUM('open', 'in-progress', 'resolved', 'closed') NOT NULL DEFAULT 'open',
    priority ENUM('low', 'medium', 'high', 'urgent') NOT NULL DEFAULT 'medium',
    category VARCHAR(100),
    user_email VARCHAR(255) NOT NULL,
    user_name VARCHAR(255),
    assignee_email VARCHAR(255),
    assignee_name VARCHAR(255),
    preferred_engineer VARCHAR(255),
    phone VARCHAR(50),
    department VARCHAR(100),
    designation VARCHAR(100),
    procurement_request ENUM('No', 'Yes') DEFAULT 'No',
    procurement_item TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    resolved_at TIMESTAMP NULL,
    created_by VARCHAR(255) NOT NULL,
    
    FOREIGN KEY (user_email) REFERENCES users(email) ON DELETE CASCADE,
    FOREIGN KEY (assignee_email) REFERENCES users(email) ON DELETE SET NULL,
    INDEX idx_status (status),
    INDEX idx_priority (priority),
    INDEX idx_user_email (user_email),
    INDEX idx_assignee_email (assignee_email),
    INDEX idx_created_at (created_at)
);

-- Ticket comments/updates table
CREATE TABLE ticket_comments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    ticket_id VARCHAR(50) NOT NULL,
    author_email VARCHAR(255) NOT NULL,
    author_name VARCHAR(255) NOT NULL,
    comment TEXT NOT NULL,
    is_internal BOOLEAN DEFAULT FALSE, -- Internal notes vs user-visible comments
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
    FOREIGN KEY (author_email) REFERENCES users(email) ON DELETE CASCADE,
    INDEX idx_ticket_id (ticket_id),
    INDEX idx_author_email (author_email),
    INDEX idx_created_at (created_at)
);

-- Ticket attachments table
CREATE TABLE ticket_attachments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    ticket_id VARCHAR(50) NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    original_name VARCHAR(255) NOT NULL,
    file_size INT NOT NULL,
    file_type VARCHAR(100) NOT NULL,
    file_path VARCHAR(500) NOT NULL,
    uploaded_by VARCHAR(255) NOT NULL,
    uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
    FOREIGN KEY (uploaded_by) REFERENCES users(email) ON DELETE CASCADE,
    INDEX idx_ticket_id (ticket_id),
    INDEX idx_uploaded_by (uploaded_by)
);

-- Ticket approvals table (for Saloni/Manager approval workflow)
CREATE TABLE ticket_approvals (
    id INT AUTO_INCREMENT PRIMARY KEY,
    ticket_id VARCHAR(50) NOT NULL,
    approver_type ENUM('saloni', 'manager') NOT NULL,
    approver_email VARCHAR(255),
    approved BOOLEAN DEFAULT NULL,
    comment TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
    FOREIGN KEY (approver_email) REFERENCES users(email) ON DELETE SET NULL,
    INDEX idx_ticket_id (ticket_id),
    INDEX idx_approver_type (approver_type),
    UNIQUE KEY unique_ticket_approver (ticket_id, approver_type)
);

-- Sessions table for authentication management
CREATE TABLE user_sessions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    token_hash VARCHAR(255) UNIQUE NOT NULL,
    user_email VARCHAR(255) NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    ip_address VARCHAR(45),
    user_agent TEXT,
    
    FOREIGN KEY (user_email) REFERENCES users(email) ON DELETE CASCADE,
    INDEX idx_token_hash (token_hash),
    INDEX idx_user_email (user_email),
    INDEX idx_expires_at (expires_at)
);

-- Insert default admin user (password: 'password')
INSERT INTO users (email, password_hash, role, name) VALUES 
('admin@ithelpdesk.com', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'admin', 'Admin User');

-- Insert demo user for UserDashboard (password: 'password')
INSERT INTO users (email, password_hash, role, name) VALUES 
('user@demo.com', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'user', 'Demo User');

-- Insert default IT engineers
INSERT INTO it_engineers (name, email, role, is_active, display_name) VALUES 
('Ankit', 'ankit@company.com', 'Senior IT Engineer', TRUE, 'Ankit'),
('Shubham', 'shubham@company.com', 'IT Support Specialist', TRUE, 'Shubham'),
('Suresh', 'suresh@company.com', 'Network Administrator', TRUE, 'Suresh'),
('Sonu', 'sonu@company.com', 'Systems Analyst', TRUE, 'Sonu');
