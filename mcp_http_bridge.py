#!/usr/bin/env python3
"""
DataBridgeAI MCP HTTP Bridge
Converts stdio MCP protocol to HTTP requests for DataBridgeAI backend.
"""
import json
import sys
import requests
import os
from typing import Dict, Any

class DataBridgeAIMCPBridge:
    def __init__(self, url: str, auth_token: str = None):
        self.url = url
        self.session = requests.Session()
        
        # Set up authentication headers
        headers = {
            "Content-Type": "application/json",
            "User-Agent": "DataBridgeAI-MCP-Bridge/1.0.0"
        }
        
        if auth_token:
            headers["Authorization"] = f"Bearer {auth_token}"
        
        self.session.headers.update(headers)
    
    def handle_request(self, request: Dict[str, Any]) -> Dict[str, Any]:
        """Forward MCP request to DataBridgeAI HTTP endpoint and return response."""
        try:
            response = self.session.post(
                self.url,
                json=request,
                timeout=30
            )
            response.raise_for_status()
            return response.json()
        except requests.exceptions.Timeout:
            return {
                "jsonrpc": "2.0",
                "id": request.get("id"),
                "error": {
                    "code": -32603,
                    "message": "Request timeout - DataBridgeAI server did not respond in time"
                }
            }
        except requests.exceptions.ConnectionError:
            return {
                "jsonrpc": "2.0",
                "id": request.get("id"),
                "error": {
                    "code": -32603,
                    "message": "Connection error - Could not connect to DataBridgeAI server"
                }
            }
        except requests.exceptions.HTTPError as e:
            return {
                "jsonrpc": "2.0",
                "id": request.get("id"),
                "error": {
                    "code": -32603,
                    "message": f"HTTP error {e.response.status_code}: {e.response.text}"
                }
            }
        except Exception as e:
            return {
                "jsonrpc": "2.0",
                "id": request.get("id"),
                "error": {
                    "code": -32603,
                    "message": f"Unexpected error: {str(e)}"
                }
            }
    
    def run(self):
        """Main loop: read from stdin, forward to HTTP, write to stdout."""
        # Send startup message to stderr like other MCP servers
        print("DataBridgeAI MCP Bridge running on stdio", file=sys.stderr)
        
        for line in sys.stdin:
            line = line.strip()
            if not line:
                continue
            
            try:
                request = json.loads(line)
                response = self.handle_request(request)
                print(json.dumps(response), flush=True)
            except json.JSONDecodeError as e:
                error_response = {
                    "jsonrpc": "2.0",
                    "id": None,
                    "error": {
                        "code": -32700,
                        "message": f"Parse error: {str(e)}"
                    }
                }
                print(json.dumps(error_response), flush=True)

if __name__ == "__main__":
    # Get configuration from command line arguments or environment variables
    if len(sys.argv) < 2:
        print("Usage: python mcp_http_bridge.py <url> [auth_token]", file=sys.stderr)
        print("   or set DATABRIDGEAI_AUTH_TOKEN environment variable", file=sys.stderr)
        sys.exit(1)
    
    url = sys.argv[1]
    auth_token = sys.argv[2] if len(sys.argv) > 2 else os.getenv("DATABRIDGEAI_AUTH_TOKEN")
    
    if not auth_token:
        print("Warning: No authentication token provided. Some features may not work.", file=sys.stderr)
    
    bridge = DataBridgeAIMCPBridge(url, auth_token)
    bridge.run()