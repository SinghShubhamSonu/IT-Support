-- Add missing columns to tickets table if they don't exist

ALTER TABLE tickets 
ADD COLUMN IF NOT EXISTS phone VARCHAR(50) AFTER user_name;

ALTER TABLE tickets 
ADD COLUMN IF NOT EXISTS department VARCHAR(100) AFTER phone;

ALTER TABLE tickets 
ADD COLUMN IF NOT EXISTS designation VARCHAR(100) AFTER department;

ALTER TABLE tickets 
ADD COLUMN IF NOT EXISTS procurement_request ENUM('No', 'Yes') DEFAULT 'No' AFTER designation;


-- Add missing columns to users table if they don't exist
ALTER TABLE users 
ADD COLUMN IF NOT EXISTS phone VARCHAR(50);

ALTER TABLE users
ADD COLUMN IF NOT EXISTS designation VARCHAR(255);

ALTER TABLE users
ADD COLUMN IF NOT EXISTS contact_number VARCHAR(50);
