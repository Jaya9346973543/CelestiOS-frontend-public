#!/usr/bin/env python3
"""
Local development server with clean URL support
Usage: python server.py
"""
import http.server
import socketserver
import os
from urllib.parse import urlparse

PORT = 8000

class CleanURLHandler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        # Parse the URL
        parsed_path = urlparse(self.path)
        path = parsed_path.path

        # Keep query string if present
        query = '?' + parsed_path.query if parsed_path.query else ''

        # Remove leading slash for file checking
        clean_path = path.lstrip('/')

        # If empty or root, serve index.html
        if not clean_path or clean_path == '/':
            self.path = '/index.html' + query
        # If path has no extension, try .html version
        elif '.' not in os.path.basename(clean_path):
            html_file = clean_path + '.html'
            if os.path.isfile(html_file):
                self.path = '/' + html_file + query
            # If .html doesn't exist, keep original path (will 404 naturally)
        # else: path already has extension, keep as-is

        # Call parent handler
        return http.server.SimpleHTTPRequestHandler.do_GET(self)

if __name__ == '__main__':
    os.chdir(os.path.dirname(os.path.abspath(__file__)))

    with socketserver.TCPServer(("0.0.0.0", PORT), CleanURLHandler) as httpd:
        print(f"[*] Server running at http://localhost:{PORT}")
        print(f"[*] Clean URLs enabled (e.g., /signup works)")
        print(f"[*] Press Ctrl+C to stop")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\n[*] Server stopped")
