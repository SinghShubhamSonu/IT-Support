#!/usr/bin/env node

/**
 * MongoDB CRUD Operations Verification Script
 * This tests all collections for proper MongoDB synchronization
 */

import http from 'http';
import https from 'https';
import { URL } from 'url';

const API_BASE = 'http://localhost:3002/api';
const TIMEOUT = 5000;

let authToken = null;

function makeRequest(method, path, body = null) {
  return new Promise((resolve, reject) => {
    const fullUrl = `${API_BASE}${path}`;
    const url = new URL(fullUrl);
    const options = {
      hostname: url.hostname,
      port: url.port || 80,
      path: url.pathname + url.search,
      method: method,
      headers: {
        'Content-Type': 'application/json',
      },
      timeout: TIMEOUT,
    };

    if (authToken) {
      options.headers['Authorization'] = `Bearer ${authToken}`;
    }

    const req = (url.protocol === 'https:' ? https : http).request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          resolve({ status: res.statusCode, data: parsed });
        } catch {
          resolve({ status: res.statusCode, data: data });
        }
      });
    });

    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Request timeout'));
    });

    if (body) {
      req.write(JSON.stringify(body));
    }
    req.end();
  });
}

async function login() {
  console.log('\n=== STEP 1: Authentication ===');
  try {
    console.log('  Attempting login...');
    const res = await makeRequest('POST', '/auth/login', {
      email: 'master@ithelpdesk.com',
      password: 'password',
    });

    console.log(`  Response status: ${res.status}`);
    console.log(`  Response data:`, res.data);

    if (res.status === 200 && res.data.token) {
      authToken = res.data.token;
      console.log('✓ Login successful');
      console.log(`  Token: ${authToken.substring(0, 30)}...`);
      return true;
    } else if (res.status === 401) {
      console.log('✗ Login failed: Invalid credentials');
      return false;
    } else if (res.status === 404) {
      console.log('✗ Login failed: Endpoint not found (404)');
      return false;
    } else {
      console.log('✗ Login failed:', res.data.error || res.status);
      return false;
    }
  } catch (error) {
    console.log('✗ Login error:', error.message);
    console.log('  Stack:', error.stack);
    return false;
  }
}

async function testGetEngineers() {
  console.log('\n=== STEP 2: GET /api/engineers ===');
  try {
    const res = await makeRequest('GET', '/engineers');
    
    if (res.status === 200 && Array.isArray(res.data)) {
      console.log(`✓ Retrieved ${res.data.length} engineers`);
      
      const active = res.data.filter(e => e.is_active || e.isActive).length;
      const inactive = res.data.filter(e => !e.is_active && !e.isActive).length;
      console.log(`  Active: ${active}, Inactive: ${inactive}`);
      
      if (res.data.length > 0) {
        console.log(`  Sample engineer: ${res.data[0].name} (${res.data[0].email})`);
      }
      
      return res.data;
    } else {
      console.log('✗ Failed to get engineers:', res.status);
      return [];
    }
  } catch (error) {
    console.log('✗ Error:', error.message);
    return [];
  }
}

async function testGetTickets() {
  console.log('\n=== STEP 3: GET /api/tickets ===');
  try {
    const res = await makeRequest('GET', '/tickets');
    
    if (res.status === 200 && Array.isArray(res.data)) {
      console.log(`✓ Retrieved ${res.data.length} tickets`);
      
      if (res.data.length > 0) {
        const statuses = {};
        res.data.forEach(t => {
          statuses[t.status] = (statuses[t.status] || 0) + 1;
        });
        console.log(`  Statuses: ${JSON.stringify(statuses)}`);
      }
      
      return res.data;
    } else {
      console.log('✗ Failed to get tickets:', res.status);
      return [];
    }
  } catch (error) {
    console.log('✗ Error:', error.message);
    return [];
  }
}

async function testCreateEngineer() {
  console.log('\n=== STEP 4: POST /api/engineers (Create) ===');
  try {
    const timestamp = Date.now();
    const testEngineer = {
      name: `Test Engineer ${timestamp}`,
      email: `test-engineer-${timestamp}@test.com`,
      role: 'IT Engineer',
      isActive: true,
    };

    const res = await makeRequest('POST', '/engineers', testEngineer);
    
    if (res.status === 201) {
      console.log('✓ Engineer created successfully');
      console.log(`  Name: ${testEngineer.name}`);
      console.log(`  Email: ${testEngineer.email}`);
      
      // Verify in database by fetching all engineers
      const allEngineers = await makeRequest('GET', '/engineers');
      const found = allEngineers.data.find(e => e.email === testEngineer.email);
      
      if (found) {
        console.log('✓ Engineer found in MongoDB');
        return found;
      } else {
        console.log('✗ Engineer NOT found in MongoDB after creation');
        return null;
      }
    } else {
      console.log('✗ Failed to create engineer:', res.status);
      console.log('  Response:', res.data);
      return null;
    }
  } catch (error) {
    console.log('✗ Error:', error.message);
    return null;
  }
}

async function testUpdateEngineer(engineer) {
  if (!engineer) {
    console.log('\n=== STEP 5: PUT /api/engineers/:id (Update) - SKIPPED ===');
    console.log('  No test engineer available');
    return false;
  }

  console.log('\n=== STEP 5: PUT /api/engineers/:id (Update) ===');
  try {
    const updates = {
      name: `${engineer.name} - Updated`,
      role: 'Senior IT Engineer',
    };

    const res = await makeRequest('PUT', `/engineers/${engineer.id}`, updates);
    
    if (res.status === 200) {
      console.log('✓ Engineer updated successfully');
      console.log(`  New name: ${updates.name}`);
      console.log(`  New role: ${updates.role}`);
      
      // Verify in database
      const allEngineers = await makeRequest('GET', '/engineers');
      const found = allEngineers.data.find(e => e.id === engineer.id);
      
      if (found && found.name === updates.name) {
        console.log('✓ Update confirmed in MongoDB');
        return true;
      } else {
        console.log('✗ Update NOT found in MongoDB');
        return false;
      }
    } else {
      console.log('✗ Failed to update engineer:', res.status);
      return false;
    }
  } catch (error) {
    console.log('✗ Error:', error.message);
    return false;
  }
}

async function testToggleEngineer(engineer) {
  if (!engineer) {
    console.log('\n=== STEP 6: PUT /api/engineers/:id (Toggle Status) - SKIPPED ===');
    console.log('  No test engineer available');
    return false;
  }

  console.log('\n=== STEP 6: PUT /api/engineers/:id (Toggle Status) ===');
  try {
    const toggleData = {
      isActive: false,
    };

    const res = await makeRequest('PUT', `/engineers/${engineer.id}`, toggleData);
    
    if (res.status === 200) {
      console.log('✓ Engineer status toggled (set to inactive)');
      
      // Verify in database
      const allEngineers = await makeRequest('GET', '/engineers');
      const found = allEngineers.data.find(e => e.id === engineer.id);
      
      if (found && !found.is_active && !found.isActive) {
        console.log('✓ Status change confirmed in MongoDB (inactive)');
        return true;
      } else {
        console.log('✗ Status change NOT confirmed in MongoDB');
        return false;
      }
    } else {
      console.log('✗ Failed to toggle engineer:', res.status);
      return false;
    }
  } catch (error) {
    console.log('✗ Error:', error.message);
    return false;
  }
}

async function testCreateTicket() {
  console.log('\n=== STEP 7: POST /api/tickets (Create) ===');
  try {
    const timestamp = Date.now();
    const testTicket = {
      title: `Test Ticket ${timestamp}`,
      description: 'This is a test ticket for MongoDB sync verification',
      category: 'Network',
      requesterName: 'Test User',
      requesterEmail: `user-${timestamp}@test.com`,
      requesterPhone: '9876543210',
      requesterDepartment: 'IT',
    };

    const res = await makeRequest('POST', '/tickets', testTicket);
    
    if (res.status === 201) {
      console.log('✓ Ticket created successfully');
      console.log(`  Title: ${testTicket.title}`);
      console.log(`  ID: ${res.data.id}`);
      
      // Verify in database by fetching all tickets
      const allTickets = await makeRequest('GET', '/tickets');
      const found = allTickets.data.find(t => t.title === testTicket.title);
      
      if (found) {
        console.log('✓ Ticket found in MongoDB');
        return found;
      } else {
        console.log('✗ Ticket NOT found in MongoDB after creation');
        return null;
      }
    } else {
      console.log('✗ Failed to create ticket:', res.status);
      console.log('  Response:', res.data);
      return null;
    }
  } catch (error) {
    console.log('✗ Error:', error.message);
    return null;
  }
}

async function testUpdateTicket(ticket) {
  if (!ticket) {
    console.log('\n=== STEP 8: PUT /api/tickets/:id (Update Status) - SKIPPED ===');
    console.log('  No test ticket available');
    return false;
  }

  console.log('\n=== STEP 8: PUT /api/tickets/:id (Update Status) ===');
  try {
    const updates = {
      status: 'in-progress',
      priority: 'high',
    };

    const res = await makeRequest('PUT', `/tickets/${ticket.id}`, updates);
    
    if (res.status === 200) {
      console.log('✓ Ticket updated successfully');
      console.log(`  New status: ${updates.status}`);
      console.log(`  New priority: ${updates.priority}`);
      
      // Verify in database
      const allTickets = await makeRequest('GET', '/tickets');
      const found = allTickets.data.find(t => t.id === ticket.id);
      
      if (found && found.status === updates.status && found.priority === updates.priority) {
        console.log('✓ Update confirmed in MongoDB');
        return true;
      } else {
        console.log('✗ Update NOT found in MongoDB');
        return false;
      }
    } else {
      console.log('✗ Failed to update ticket:', res.status);
      return false;
    }
  } catch (error) {
    console.log('✗ Error:', error.message);
    return false;
  }
}

async function testDeleteEngineer(engineer) {
  if (!engineer) {
    console.log('\n=== STEP 9: DELETE /api/engineers/:id - SKIPPED ===');
    console.log('  No test engineer available');
    return false;
  }

  console.log('\n=== STEP 9: DELETE /api/engineers/:id ===');
  try {
    const res = await makeRequest('DELETE', `/engineers/${engineer.id}`);
    
    if (res.status === 200) {
      console.log('✓ Engineer deleted successfully');
      
      // Verify NOT in database
      const allEngineers = await makeRequest('GET', '/engineers');
      const found = allEngineers.data.find(e => e.id === engineer.id);
      
      if (!found) {
        console.log('✓ Engineer removal confirmed in MongoDB (not found)');
        return true;
      } else {
        console.log('✗ Engineer still exists in MongoDB after deletion');
        return false;
      }
    } else {
      console.log('✗ Failed to delete engineer:', res.status);
      return false;
    }
  } catch (error) {
    console.log('✗ Error:', error.message);
    return false;
  }
}

async function testDeleteTicket(ticket) {
  if (!ticket) {
    console.log('\n=== STEP 10: DELETE /api/tickets/:id - SKIPPED ===');
    console.log('  No test ticket available');
    return false;
  }

  console.log('\n=== STEP 10: DELETE /api/tickets/:id ===');
  try {
    const res = await makeRequest('DELETE', `/tickets/${ticket.id}`);
    
    if (res.status === 200) {
      console.log('✓ Ticket deleted successfully');
      
      // Verify NOT in database
      const allTickets = await makeRequest('GET', '/tickets');
      const found = allTickets.data.find(t => t.id === ticket.id);
      
      if (!found) {
        console.log('✓ Ticket removal confirmed in MongoDB (not found)');
        return true;
      } else {
        console.log('✗ Ticket still exists in MongoDB after deletion');
        return false;
      }
    } else {
      console.log('✗ Failed to delete ticket:', res.status);
      return false;
    }
  } catch (error) {
    console.log('✗ Error:', error.message);
    return false;
  }
}

async function main() {
  console.log('🔍 MongoDB CRUD Operations Verification Test');
  console.log('=============================================');

  try {
    // Step 1: Login
    const loginSuccess = await login();
    if (!loginSuccess) {
      console.log('\n❌ Cannot proceed without authentication');
      process.exit(1);
    }

    // Step 2-3: GET Operations
    await testGetEngineers();
    await testGetTickets();

    // Step 4-6: CREATE and UPDATE Engineers
    const testEngineer = await testCreateEngineer();
    if (testEngineer) {
      await testUpdateEngineer(testEngineer);
      await testToggleEngineer(testEngineer);
      await testDeleteEngineer(testEngineer);
    }

    // Step 7-10: CREATE, UPDATE, DELETE Tickets
    const testTicket = await testCreateTicket();
    if (testTicket) {
      await testUpdateTicket(testTicket);
      await testDeleteTicket(testTicket);
    }

    console.log('\n✅ MongoDB Sync Verification Complete');
    console.log('===========================================\n');
  } catch (error) {
    console.error('\n❌ Fatal error:', error.message);
    process.exit(1);
  }
}

main();
