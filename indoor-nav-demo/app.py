"""Indoor Navigation AR Demo - Flask Server"""
from flask import Flask, send_from_directory, jsonify
import os

app = Flask(__name__, static_folder='static')

@app.route('/')
def index():
    return send_from_directory('static', 'index.html')

@app.route('/static/<path:path>')
def serve_static(path):
    return send_from_directory('static', path)

@app.route('/data/<path:path>')
def serve_data(path):
    return send_from_directory('static/data', path)

if __name__ == '__main__':
    print("Indoor Navigation AR Demo")
    print("Open http://localhost:5000 in your browser")
    app.run(host='0.0.0.0', port=5000, debug=True)
