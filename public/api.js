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
        const error = new Error(errorMsg);
        if (json.error?.help_topic) error.helpTopic = json.error.help_topic;
        throw error;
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
  static async acceptInvitation(token) {
    return this.request('/invitations/accept', 'POST', { token }, { redirectOnUnauthorized: false });
  }
  
  // Specific API calls
  static getPersonalTasks(filters) {
    return this.get(`/me/tasks?${new URLSearchParams(filters)}`);
  }
  static boardEndpoint(boardId, resource = '') {
    if (!Number.isInteger(Number(boardId)) || Number(boardId) <= 0) {
      throw new Error('Selecciona un tablero válido.');
    }
    return `/boards/${Number(boardId)}${resource}`;
  }

  static async getBoards(limit = 50, offset = 0, archived = 'all') {
    return this.get(`/boards?${new URLSearchParams({ limit, offset, archived })}`);
  }
  static async createBoard(data) { return this.post('/boards', data); }
  static async updateBoard(boardId, data) { return this.request(this.boardEndpoint(boardId), 'PATCH', data); }
  static async duplicateBoard(boardId, data) {
    return this.post(this.boardEndpoint(boardId, '/duplicate'), data);
  }
  static async archiveBoard(boardId) { return this.post(this.boardEndpoint(boardId, '/archive')); }
  static async restoreBoard(boardId) { return this.post(this.boardEndpoint(boardId, '/restore')); }
  static async deleteBoard(boardId, confirmationName) {
    return this.request(this.boardEndpoint(boardId), 'DELETE', { confirmation_name: confirmationName });
  }
  static async getBoardInvitations(boardId, limit = 25, offset = 0) {
    return this.get(this.boardEndpoint(boardId, `/invitations?limit=${limit}&offset=${offset}`));
  }
  static async createBoardInvitation(boardId, invitation) {
    return this.post(this.boardEndpoint(boardId, '/invitations'), invitation);
  }
  static async resendBoardInvitation(boardId, invitationId, expiresInDays = 7) {
    return this.post(this.boardEndpoint(boardId, `/invitations/${invitationId}/resend`), {
      expires_in_days: expiresInDays
    });
  }
  static async cancelBoardInvitation(boardId, invitationId) {
    return this.delete(this.boardEndpoint(boardId, `/invitations/${invitationId}`));
  }
  static async getBoardMembers(boardId, limit = 50, offset = 0) {
    return this.get(this.boardEndpoint(boardId, `/members?limit=${limit}&offset=${offset}`));
  }
  static async updateBoardMemberRole(boardId, memberId, role) {
    return this.request(this.boardEndpoint(boardId, `/members/${memberId}`), 'PATCH', { role });
  }
  static async removeBoardMember(boardId, memberId) {
    return this.delete(this.boardEndpoint(boardId, `/members/${memberId}`));
  }
  static async leaveBoard(boardId) {
    return this.post(this.boardEndpoint(boardId, '/members/leave'));
  }
  static async transferBoardOwnership(boardId, memberId) {
    return this.post(this.boardEndpoint(boardId, `/members/${memberId}/transfer-ownership`));
  }
  static async getBoardProject(boardId) {
    return this.get(this.boardEndpoint(boardId, '/project'));
  }
  static async updateBoardProject(boardId, settings) {
    return this.request(this.boardEndpoint(boardId, '/project'), 'PATCH', settings);
  }
  static async getProjectParticipants(boardId, limit = 50, offset = 0) {
    return this.get(this.boardEndpoint(boardId, `/project/participants?limit=${limit}&offset=${offset}`));
  }
  static async getCustomFields(boardId) {
    return this.get(this.boardEndpoint(boardId, '/custom-fields'));
  }
  static async createCustomField(boardId, definition) {
    return this.post(this.boardEndpoint(boardId, '/custom-fields'), definition);
  }
  static async updateCustomField(boardId, fieldId, definition) {
    return this.put(this.boardEndpoint(boardId, `/custom-fields/${Number(fieldId)}`), definition);
  }
  static async deleteCustomField(boardId, fieldId) {
    return this.delete(this.boardEndpoint(boardId, `/custom-fields/${Number(fieldId)}`));
  }
  static async getCardCustomFields(boardId, taskId) {
    return this.get(this.boardEndpoint(boardId, `/tasks/${Number(taskId)}/custom-fields`));
  }
  static async updateCardCustomFields(boardId, taskId, values) {
    return this.put(this.boardEndpoint(boardId, `/tasks/${Number(taskId)}/custom-fields`), { values });
  }
  static async getProjectSprints(boardId) {
    return this.get(this.boardEndpoint(boardId, '/sprints'));
  }
  static async createProjectSprint(boardId, sprint) {
    return this.post(this.boardEndpoint(boardId, '/sprints'), sprint);
  }
  static async updateProjectSprint(boardId, sprintId, sprint) {
    return this.put(this.boardEndpoint(boardId, `/sprints/${Number(sprintId)}`), sprint);
  }
  static async deleteProjectSprint(boardId, sprintId) {
    return this.delete(this.boardEndpoint(boardId, `/sprints/${Number(sprintId)}`));
  }
  static async getCardProjectPlanning(boardId, taskId) {
    return this.get(this.boardEndpoint(boardId, `/tasks/${Number(taskId)}/project-planning`));
  }
  static async updateCardProjectPlanning(boardId, taskId, planning) {
    return this.put(this.boardEndpoint(boardId, `/tasks/${Number(taskId)}/project-planning`), planning);
  }
  static async getCardDependencies(boardId, taskId) {
    return this.get(this.boardEndpoint(boardId, `/tasks/${Number(taskId)}/dependencies`));
  }
  static async updateCardDependencies(boardId, taskId, dependencies) {
    return this.put(this.boardEndpoint(boardId, `/tasks/${Number(taskId)}/dependencies`), {
      dependencies
    });
  }
  static async getProjectResources(boardId) {
    return this.get(this.boardEndpoint(boardId, '/resources'));
  }
  static async createProjectResource(boardId, resource) {
    return this.post(this.boardEndpoint(boardId, '/resources'), resource);
  }
  static async updateProjectResource(boardId, resourceId, resource) {
    return this.put(this.boardEndpoint(boardId, `/resources/${Number(resourceId)}`), resource);
  }
  static async deleteProjectResource(boardId, resourceId) {
    return this.delete(this.boardEndpoint(boardId, `/resources/${Number(resourceId)}`));
  }
  static async getCardResources(boardId, taskId) {
    return this.get(this.boardEndpoint(boardId, `/tasks/${Number(taskId)}/resources`));
  }
  static async updateCardResources(boardId, taskId, resourceIds) {
    return this.put(this.boardEndpoint(boardId, `/tasks/${Number(taskId)}/resources`), {
      resource_ids: resourceIds
    });
  }
  static async getCardFinancial(boardId, taskId) {
    return this.get(this.boardEndpoint(boardId, `/tasks/${Number(taskId)}/financial`));
  }
  static async updateCardFinancial(boardId, taskId, financial) {
    return this.put(this.boardEndpoint(boardId, `/tasks/${Number(taskId)}/financial`), financial);
  }
  static async updateSprintFinancial(boardId, sprintId, financial) {
    return this.put(this.boardEndpoint(boardId, `/sprints/${Number(sprintId)}/financial`), financial);
  }
  static async getProjectTools(boardId) {
    return this.get(this.boardEndpoint(boardId, '/project-tools'));
  }
  static async getProjectViewCards(boardId, viewId) {
    return this.get(this.boardEndpoint(boardId, `/project-tools/views/${Number(viewId)}/cards`));
  }

  static async downloadBoardExport(boardId) {
    const response = await fetch(`${API_URL}${this.boardEndpoint(boardId, '/export')}`, {
      headers: this.getHeaders()
    });
    if (response.status === 401) {
      localStorage.removeItem('andriu-token');
      window.location.href = 'login.html';
      return null;
    }
    if (!response.ok) {
      let payload = {};
      try { payload = await response.json(); } catch { /* The API returned a non-JSON error. */ }
      throw new Error(payload.error?.message || payload.error || 'No se pudo exportar el tablero.');
    }
    const disposition = response.headers.get('Content-Disposition') || '';
    const fileName = disposition.match(/filename="([^"]+)"/)?.[1] || 'tablero-dexflow.json';
    return { blob: await response.blob(), fileName };
  }

  static async sendBoardImport(endpoint, workspaceId, rawDocument, file, previewToken = null) {
    const token = localStorage.getItem('andriu-token');
    const headers = {
      'Content-Type': 'application/json',
      'X-Import-Filename': encodeURIComponent(file.name),
      ...(file.type ? { 'X-Import-Mime': file.type } : {}),
      ...(previewToken ? { 'X-Import-Token': previewToken } : {}),
      ...(token ? { 'Authorization': `Bearer ${token}` } : {})
    };
    const response = await fetch(
      `${API_URL}/boards/import${endpoint}?workspace_id=${Number(workspaceId)}`,
      { method: 'POST', headers, body: rawDocument }
    );
    if (response.status === 401) {
      localStorage.removeItem('andriu-token');
      window.location.href = 'login.html';
      return null;
    }
    let payload = {};
    try { payload = await response.json(); } catch { /* The API returned a non-JSON error. */ }
    if (!response.ok) {
      throw new Error(payload.error?.message || payload.error || 'No se pudo procesar el archivo.');
    }
    return payload.data;
  }

  static async previewBoardImport(workspaceId, rawDocument, file) {
    return this.sendBoardImport('/preview', workspaceId, rawDocument, file);
  }

  static async importBoard(workspaceId, rawDocument, file, previewToken) {
    return this.sendBoardImport('', workspaceId, rawDocument, file, previewToken);
  }

  static async getTasks(boardId) { return this.get(this.boardEndpoint(boardId, '/tasks')); }
  static async getArchivedTasks(boardId, limit = 50, offset = 0) {
    return this.get(this.boardEndpoint(boardId, `/tasks/archived?limit=${limit}&offset=${offset}`));
  }
  static async createTask(boardId, data) { return this.post(this.boardEndpoint(boardId, '/tasks'), data); }
  static async updateTask(boardId, id, data) { return this.put(this.boardEndpoint(boardId, `/tasks/${id}`), data); }
  static async reorderTask(boardId, id, columnId, positionOrder) {
    return this.request(this.boardEndpoint(boardId, `/tasks/${id}/reorder`), 'PATCH', {
      column_id: columnId,
      position_order: positionOrder
    });
  }
  static async copyTask(boardId, id, destination) {
    return this.post(this.boardEndpoint(boardId, `/tasks/${id}/copy`), destination);
  }
  static async moveTask(boardId, id, destination) {
    return this.post(this.boardEndpoint(boardId, `/tasks/${id}/move`), destination);
  }
  static async deleteTask(boardId, id) { return this.delete(this.boardEndpoint(boardId, `/tasks/${id}`)); }
  static async restoreTask(boardId, id) {
    return this.post(this.boardEndpoint(boardId, `/tasks/${id}/restore`));
  }
  static async permanentlyDeleteTask(boardId, id) {
    return this.delete(this.boardEndpoint(boardId, `/tasks/${id}/permanent`));
  }
  static async searchTaskLocations(boardId, taskId, query) {
    return this.get(this.boardEndpoint(
      boardId,
      `/tasks/${Number(taskId)}/location-suggestions?query=${encodeURIComponent(query)}`
    ));
  }
  static async updateTaskLocation(boardId, taskId, location) {
    return this.request(
      this.boardEndpoint(boardId, `/tasks/${Number(taskId)}/location`),
      'PATCH',
      location
    );
  }
  static checklistEndpoint(boardId, taskId, resource = '') {
    return this.boardEndpoint(boardId, `/tasks/${Number(taskId)}/checklists${resource}`);
  }
  static async getChecklists(boardId, taskId) {
    return this.get(this.checklistEndpoint(boardId, taskId));
  }
  static async createChecklist(boardId, taskId, title) {
    return this.post(this.checklistEndpoint(boardId, taskId), { title });
  }
  static async updateChecklist(boardId, taskId, checklistId, title) {
    return this.request(this.checklistEndpoint(boardId, taskId, `/${checklistId}`), 'PATCH', { title });
  }
  static async deleteChecklist(boardId, taskId, checklistId) {
    return this.delete(this.checklistEndpoint(boardId, taskId, `/${checklistId}`));
  }
  static async reorderChecklist(boardId, taskId, checklistId, positionOrder) {
    return this.request(
      this.checklistEndpoint(boardId, taskId, `/${checklistId}/reorder`),
      'PATCH',
      { position_order: positionOrder }
    );
  }
  static async createChecklistItem(boardId, taskId, checklistId, item) {
    return this.post(this.checklistEndpoint(boardId, taskId, `/${checklistId}/items`), item);
  }
  static async updateChecklistItem(boardId, taskId, checklistId, itemId, changes) {
    return this.request(
      this.checklistEndpoint(boardId, taskId, `/${checklistId}/items/${itemId}`),
      'PATCH',
      changes
    );
  }
  static async deleteChecklistItem(boardId, taskId, checklistId, itemId) {
    return this.delete(this.checklistEndpoint(boardId, taskId, `/${checklistId}/items/${itemId}`));
  }
  static async reorderChecklistItem(boardId, taskId, checklistId, itemId, positionOrder) {
    return this.request(
      this.checklistEndpoint(boardId, taskId, `/${checklistId}/items/${itemId}/reorder`),
      'PATCH',
      { position_order: positionOrder }
    );
  }
  static async convertChecklistItem(boardId, taskId, checklistId, itemId, columnId) {
    return this.post(
      this.checklistEndpoint(boardId, taskId, `/${checklistId}/items/${itemId}/convert`),
      columnId ? { column_id: columnId } : {}
    );
  }
  static async getCardTimeline(boardId, taskId, limit = 25, offset = 0) {
    return this.get(this.boardEndpoint(
      boardId,
      `/tasks/${Number(taskId)}/timeline?limit=${limit}&offset=${offset}`
    ));
  }
  static async createComment(boardId, taskId, comment) {
    return this.post(this.boardEndpoint(boardId, `/tasks/${Number(taskId)}/comments`), comment);
  }
  static async updateComment(boardId, taskId, commentId, comment) {
    return this.request(
      this.boardEndpoint(boardId, `/tasks/${Number(taskId)}/comments/${commentId}`),
      'PATCH',
      comment
    );
  }
  static async deleteComment(boardId, taskId, commentId) {
    return this.delete(this.boardEndpoint(boardId, `/tasks/${Number(taskId)}/comments/${commentId}`));
  }

  static attachmentEndpoint(boardId, taskId, resource = '') {
    return this.boardEndpoint(boardId, `/tasks/${Number(taskId)}/attachments${resource}`);
  }
  static async getAttachments(boardId, taskId) {
    return this.get(this.attachmentEndpoint(boardId, taskId));
  }
  static async createAttachmentLink(boardId, taskId, link) {
    return this.post(this.attachmentEndpoint(boardId, taskId, '/links'), link);
  }
  static async renameAttachment(boardId, taskId, attachmentId, displayName) {
    return this.request(
      this.attachmentEndpoint(boardId, taskId, `/${attachmentId}`),
      'PATCH',
      { display_name: displayName }
    );
  }
  static async setAttachmentCover(boardId, taskId, attachmentId) {
    // PostgreSQL BIGSERIAL identifiers arrive as strings; the write contract expects a number.
    const coverId = attachmentId === null ? null : Number(attachmentId);
    if (coverId !== null && (!Number.isSafeInteger(coverId) || coverId <= 0)) {
      throw new Error('No se pudo identificar la imagen de portada. Selecciónala nuevamente.');
    }
    return this.request(
      this.attachmentEndpoint(boardId, taskId, '/cover'),
      'PATCH',
      { attachment_id: coverId }
    );
  }
  static async deleteAttachment(boardId, taskId, attachmentId) {
    return this.delete(this.attachmentEndpoint(boardId, taskId, `/${attachmentId}`));
  }
  static async getAttachmentAccess(boardId, taskId, attachmentId, preview = false) {
    return this.get(this.attachmentEndpoint(
      boardId,
      taskId,
      `/${attachmentId}/access?preview=${preview}`
    ));
  }
  static async uploadAttachment(boardId, taskId, file, { onProgress, signal } = {}) {
    const intent = await this.post(this.attachmentEndpoint(boardId, taskId, '/uploads'), {
      original_name: file.name,
      mime_type: file.type || 'application/octet-stream',
      size_bytes: file.size
    });
    const formData = new FormData();
    formData.append('file', file);
    formData.append('api_key', intent.upload.apiKey);
    formData.append('signature', intent.upload.signature);
    Object.entries(intent.upload.params).forEach(([key, value]) => formData.append(key, value));

    const cloudData = await new Promise((resolve, reject) => {
      const request = new XMLHttpRequest();
      const abort = () => request.abort();
      request.open('POST', intent.upload.endpoint);
      request.upload.addEventListener('progress', (event) => {
        if (event.lengthComputable && onProgress) {
          onProgress(Math.round((event.loaded / event.total) * 100));
        }
      });
      request.addEventListener('load', () => {
        signal?.removeEventListener('abort', abort);
        let response;
        try {
          response = JSON.parse(request.responseText);
        } catch {
          reject(new Error('El proveedor devolvió una respuesta inválida.'));
          return;
        }
        if (request.status < 200 || request.status >= 300) {
          reject(new Error(response.error?.message || 'No se pudo subir el archivo.'));
          return;
        }
        resolve(response);
      });
      request.addEventListener('error', () => reject(new Error('No se pudo conectar con el almacenamiento.')));
      request.addEventListener('abort', () => reject(new DOMException('Carga cancelada', 'AbortError')));
      if (signal?.aborted) {
        reject(new DOMException('Carga cancelada', 'AbortError'));
        return;
      }
      signal?.addEventListener('abort', abort, { once: true });
      request.send(formData);
    });

    return this.post(
      this.attachmentEndpoint(boardId, taskId, `/${intent.attachment.id}/confirm`),
      {
        upload_token: intent.upload.token,
        asset_id: cloudData.asset_id,
        public_id: cloudData.public_id,
        resource_type: cloudData.resource_type,
        format: cloudData.format,
        bytes: cloudData.bytes,
        version: cloudData.version,
        signature: cloudData.signature
      }
    );
  }

  static async getColumns(boardId) { return this.get(this.boardEndpoint(boardId, '/columns')); }
  static async createColumn(boardId, data) { return this.post(this.boardEndpoint(boardId, '/columns'), data); }
  static async updateColumn(boardId, id, data) { return this.put(this.boardEndpoint(boardId, `/columns/${id}`), data); }
  static async reorderColumn(boardId, id, positionOrder) { return this.request(this.boardEndpoint(boardId, `/columns/${id}/reorder`), 'PATCH', { position_order: positionOrder }); }
  static async deleteColumn(boardId, id, targetColumnId = null) { return this.request(this.boardEndpoint(boardId, `/columns/${id}`), 'DELETE', { target_column_id: targetColumnId }); }

  static async getWidgetPreferences() { return this.get('/widget'); }
  static async saveWidgetPreferences(preferences) { return this.put('/widget', preferences); }
  static async getSubjectSettings(boardId) { return this.get(this.boardEndpoint(boardId, '/catalogs/subject-settings')); }
  static async saveSubjectSettings(boardId, label) { return this.put(this.boardEndpoint(boardId, '/catalogs/subject-settings'), { label }); }
  static async createSubject(boardId, subject) { return this.post(this.boardEndpoint(boardId, '/catalogs/subjects'), subject); }
  static async updateSubject(boardId, id, subject) { return this.put(this.boardEndpoint(boardId, `/catalogs/subjects/${id}`), subject); }
  static async deleteSubject(boardId, id, replacementId = null) { return this.request(this.boardEndpoint(boardId, `/catalogs/subjects/${id}`), 'DELETE', { replacement_id: replacementId }); }

  static async getSubjects(boardId) { return this.get(this.boardEndpoint(boardId, '/catalogs/subjects')); }
  static async getPriorities(boardId) { return this.get(this.boardEndpoint(boardId, '/catalogs/priorities')); }
  static async getLabels(boardId) { return this.get(this.boardEndpoint(boardId, '/catalogs/labels')); }
  static async createLabel(boardId, label) {
    return this.post(this.boardEndpoint(boardId, '/catalogs/labels'), label);
  }
  static async updateLabel(boardId, labelId, label) {
    return this.put(this.boardEndpoint(boardId, `/catalogs/labels/${labelId}`), label);
  }
  static async deleteLabel(boardId, labelId) {
    return this.delete(this.boardEndpoint(boardId, `/catalogs/labels/${labelId}`));
  }

  static async getSettings(boardId) { return this.get(this.boardEndpoint(boardId, '/settings')); }
  static async updateSettings(boardId, settings) { return this.put(this.boardEndpoint(boardId, '/settings'), settings); }
  static async replaceColorRules(boardId, rules) {
    return this.put(this.boardEndpoint(boardId, '/settings/color-rules'), { rules });
  }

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
    if (signatureRes.allowedFormats) formData.append('allowed_formats', signatureRes.allowedFormats);

    const cloudinaryUrl = `https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`;
    const uploadRes = await fetch(cloudinaryUrl, {
      method: 'POST',
      body: formData
    });

    if (!uploadRes.ok) {
      throw new Error('No se pudo subir la imagen al almacenamiento. Reintenta con un archivo JPG, PNG, GIF o WebP.');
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
