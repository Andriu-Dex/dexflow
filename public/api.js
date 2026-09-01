const API_URL = '/api';

class ApiClient {
  static getHeaders() {
    const token = localStorage.getItem('andriu-token');
    return {
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {})
    };
  }

  static async request(endpoint, method = 'GET', body = null, options = {}) {
    try {
      const requestOptions = {
        method,
        headers: this.getHeaders(),
      };
      if (body) requestOptions.body = JSON.stringify(body);

      const res = await fetch(`${API_URL}${endpoint}`, requestOptions);
      
      if (res.status === 401 && options.redirectOnUnauthorized !== false) {
        // Unauthorized, clear token and redirect to login
        localStorage.removeItem('andriu-token');
        window.location.href = 'login.html';
        return;
      }
      
      if (res.status === 204) {
        return null;
      }
      
      const json = await res.json();
      
      if (!res.ok) {
        const errorMsg = json.error?.message || json.error || 'API Error';
        throw new Error(errorMsg);
      }
      
      return json.data !== undefined ? json.data : json;
    } catch (err) {
      console.error('API Request failed:', err);
      throw err;
    }
  }

  static async get(endpoint) { return this.request(endpoint, 'GET'); }
  static async post(endpoint, data) { return this.request(endpoint, 'POST', data); }
  static async put(endpoint, data) { return this.request(endpoint, 'PUT', data); }
  static async delete(endpoint) { return this.request(endpoint, 'DELETE'); }

  static async login(credentials) {
    return this.request('/auth/login', 'POST', credentials, { redirectOnUnauthorized: false });
  }
  static async register(account) {
    return this.request('/auth/register', 'POST', account, { redirectOnUnauthorized: false });
  }
  static async googleLogin(idToken) {
    return this.request('/auth/google', 'POST', { idToken }, { redirectOnUnauthorized: false });
  }
  static async requestPasswordReset(email) {
    return this.request('/auth/forgot-password', 'POST', { email }, { redirectOnUnauthorized: false });
  }
  static async resetPassword(token, newPassword) {
    return this.request('/auth/reset-password', 'POST', { token, newPassword }, { redirectOnUnauthorized: false });
  }
  
  // Specific API calls
  static async getTasks() { return this.get('/tasks'); }
  static async createTask(data) { return this.post('/tasks', data); }
  static async updateTask(id, data) { return this.put(`/tasks/${id}`, data); }
  static async reorderTask(id, columnId, positionOrder) {
    return this.request(`/tasks/${id}/reorder`, 'PATCH', {
      column_id: columnId,
      position_order: positionOrder
    });
  }
  static async deleteTask(id) { return this.delete(`/tasks/${id}`); }

  static async getColumns() { return this.get('/columns'); }
  static async createColumn(data) { return this.post('/columns', data); }
  static async updateColumn(id, data) { return this.put(`/columns/${id}`, data); }
  static async reorderColumn(id, positionOrder) { return this.request(`/columns/${id}/reorder`, 'PATCH', { position_order: positionOrder }); }
  static async deleteColumn(id) { return this.delete(`/columns/${id}`); }

  static async getCatalogs() { return this.get('/catalogs'); }
  static async createCatalogItem(data) { return this.post('/catalogs', data); }
  static async deleteCatalogItem(id, type) { return this.delete(`/catalogs/${id}?type=${type}`); }

  // Cloudinary Direct Upload
  static async uploadImageToCloudinary(file, taskId = null) {
    // 1. Get signature from our backend
    const signatureRes = await this.get('/images/signature');
    const { signature, timestamp, folder, apiKey, cloudName } = signatureRes;

    // 2. Upload directly to Cloudinary
    const formData = new FormData();
    formData.append('file', file);
    formData.append('api_key', apiKey);
    formData.append('timestamp', timestamp);
    formData.append('signature', signature);
    formData.append('folder', folder);

    const cloudinaryUrl = `https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`;
    const uploadRes = await fetch(cloudinaryUrl, {
      method: 'POST',
      body: formData
    });

    if (!uploadRes.ok) {
      throw new Error('Failed to upload image to Cloudinary');
    }

    const cloudData = await uploadRes.json();

    // If no taskId is provided (e.g., animations/backgrounds), just return the URL
    if (!taskId) {
      return {
        url: cloudData.secure_url,
        publicId: cloudData.public_id
      };
    }

    // 3. Save metadata to our backend (for task images)
    const metaData = {
      task_id: taskId,
      asset_id: cloudData.asset_id,
      public_id: cloudData.public_id,
      original_filename: cloudData.original_filename,
      secure_url: cloudData.secure_url,
      resource_type: cloudData.resource_type,
      format: cloudData.format,
      version: cloudData.version,
      signature: cloudData.signature
    };

    return this.post('/images', metaData);
  }
}

window.api = ApiClient;
