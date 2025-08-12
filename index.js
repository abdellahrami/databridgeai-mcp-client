#!/usr/bin/env node

/**
 * DataBridgeAI MCP HTTP Bridge - Node.js version
 * Simple stdio-to-HTTP bridge for DataBridgeAI MCP server
 */

const https = require('https');
const http = require('http');

// Get configuration from command line arguments or environment
const args = process.argv.slice(2);

if (args.length < 1) {
    console.error('Usage: node index.js <url> [auth_token]');
    console.error('   or set DATABRIDGEAI_AUTH_TOKEN environment variable');
    process.exit(1);
}

const url = args[0];
const authToken = args[1] || process.env.DATABRIDGEAI_AUTH_TOKEN;

if (!authToken) {
    console.error('Warning: No authentication token provided. Some features may not work.');
}

// Send startup message to stderr like other MCP servers
console.error('DataBridgeAI MCP Client running on stdio');

// Set up stdin to read line by line
process.stdin.setEncoding('utf8');

// Process each line from stdin
const readline = require('readline');
const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: false
});

rl.on('line', (line) => {
    line = line.trim();
    if (!line) return;
    
    try {
        const request = JSON.parse(line);
        handleRequest(request);
    } catch (error) {
        const errorResponse = {
            jsonrpc: '2.0',
            id: null,
            error: {
                code: -32700,
                message: `Parse error: ${error.message}`
            }
        };
        console.log(JSON.stringify(errorResponse));
    }
});

function handleRequest(request) {
    const data = JSON.stringify(request);
    const urlObj = new URL(url);
    
    const options = {
        hostname: urlObj.hostname,
        port: urlObj.port || (urlObj.protocol === 'https:' ? 443 : 80),
        path: urlObj.pathname + (urlObj.search || ''),
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'DataBridgeAI-MCP-Bridge/1.0.0'
        },
        timeout: 30000
    };
    
    if (authToken) {
        options.headers['Authorization'] = `Bearer ${authToken}`;
    }
    
    const httpModule = urlObj.protocol === 'https:' ? https : http;
    
    const req = httpModule.request(options, (res) => {
        let body = '';
        
        res.on('data', (chunk) => {
            body += chunk;
        });
        
        res.on('end', () => {
            try {
                const response = JSON.parse(body);
                console.log(JSON.stringify(response));
            } catch (error) {
                const errorResponse = {
                    jsonrpc: '2.0',
                    id: request.id,
                    error: {
                        code: -32603,
                        message: `Invalid JSON response: ${error.message}`
                    }
                };
                console.log(JSON.stringify(errorResponse));
            }
        });
    });
    
    req.on('error', (error) => {
        const errorResponse = {
            jsonrpc: '2.0',
            id: request.id,
            error: {
                code: -32603,
                message: `Request failed: ${error.message}`
            }
        };
        console.log(JSON.stringify(errorResponse));
    });
    
    req.on('timeout', () => {
        req.destroy();
        const errorResponse = {
            jsonrpc: '2.0',
            id: request.id,
            error: {
                code: -32603,
                message: 'Request timeout - DataBridgeAI server did not respond in time'
            }
        };
        console.log(JSON.stringify(errorResponse));
    });
    
    req.write(data);
    req.end();
}

// Handle process termination
process.on('SIGINT', () => process.exit(0));
process.on('SIGTERM', () => process.exit(0));