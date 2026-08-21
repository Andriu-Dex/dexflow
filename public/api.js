const API_URL = 'http://localhost:3000/api';

class ApiClient {
  static getHeaders() {
    const token = localStorage.getItem('andriu-token');
    return {
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': \`Bearer \${token}\` } : {})
    };
  }

  static async request(endpoint, method = 'GET', body = null) {
    try {
      const options = {
        method,
        headers: this.getHeaders(),
      };
      if (body) options.body = JSON.stringify(body);

      const res = await fetch(\`\${API_URL}\${endpoint}\`, options);
      
      if (res.status === 401) {
        // Unauthorized, clear token and redirect to login
        localStorage.removeItem('andriu-token');
        window.location.href = 'login.html';
        return;
      }
      
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'API Error');
      return data;
    } catch (err) {
      console.error('API Request failed:', err);
      throw err;
    }
  }

  static async get(endpoint) { return this.request(endpoint, 'GET'); }
  static async post(endpoint, data) { return this.request(endpoint, 'POST', data); }
  static async put(endpoint, data) { return this.request(endpoint, 'PUT', data); }
  static async delete(endpoint) { return this.request(endpoint, 'DELETE'); }
  
  // Specific API calls
  static async getTasks() { return this.get('/tasks'); }
  static async createTask(data) { return this.post('/tasks', data); }
  static async updateTask(id, data) { return this.put(\`/tasks/\${id}\`, data); }
  static async deleteTask(id) { return this.delete(\`/tasks/\${id}\`); }

  static async getColumns() { return this.get('/columns'); }
  static async createColumn(data) { return this.post('/columns', data); }
  static async updateColumn(id, data) { return this.put(\`/columns/\${id}\`, data); }
  static async deleteColumn(id) { return this.delete(\`/columns/\${id}\`); }

  static async getCatalogs() { return this.get('/catalogs'); }
  static async createCatalogItem(data) { return this.post('/catalogs', data); }
  static async deleteCatalogItem(id, type) { return this.delete(\`/catalogs/\${id}?type=\${type}\`); }
}

window.api = ApiClient;
