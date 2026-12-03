// ============================================
// DEXFLOW — Project Management App
// ============================================

// ---- CONSTANTS ----
const BG_SOLID_COLORS = [
  '#181b34', '#1a1a2e', '#16213e', '#0f3460', '#1b262c',
  '#2c003e', '#3c1361', '#1e3a5f', '#0d1b2a', '#1b2838',
  '#2d132c', '#1a1a1a', '#252525', '#1c2833', '#0b0c10',
  '#1b1b2f', '#162447', '#1f4068', '#0c1821', '#141e30'
];

const BG_GRADIENTS = [
  { name: 'Midnight', value: 'linear-gradient(135deg, #0c1445 0%, #1a237e 100%)' },
  { name: 'Aurora', value: 'linear-gradient(135deg, #00c9ff 0%, #92fe9d 100%)' },
  { name: 'Sunset', value: 'linear-gradient(135deg, #fa709a 0%, #fee140 100%)' },
  { name: 'Ocean', value: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)' },
  { name: 'Forest', value: 'linear-gradient(135deg, #134e5e 0%, #71b280 100%)' },
  { name: 'Cosmic', value: 'linear-gradient(135deg, #cb2d3e 0%, #ef473a 100%)' },
  { name: 'Lavender', value: 'linear-gradient(135deg, #c471f5 0%, #fa71cd 100%)' },
  { name: 'Deep Space', value: 'linear-gradient(135deg, #000428 0%, #004e92 100%)' },
  { name: 'Emerald', value: 'linear-gradient(135deg, #11998e 0%, #38ef7d 100%)' },
  { name: 'Warm Flame', value: 'linear-gradient(135deg, #f12711 0%, #f5af19 100%)' },
  { name: 'Royal', value: 'linear-gradient(135deg, #141e30 0%, #243b55 100%)' },
  { name: 'Nebula', value: 'linear-gradient(135deg, #4e54c8 0%, #8f94fb 100%)' }
];

const STORAGE_KEY = 'dex-flow-data';
const CURRENT_BOARD_KEY = 'dex-flow-current-board';

// ---- STATE ----
let state = {
  boards: [],
  currentBoardId: null,
  tasks: [],
  members: [],
  labels: [],
  columns: [
    { id: 'col_1', label: 'Genericas', color: '#e2445c', isDone: false },
    { id: 'col_2', label: 'En espera', color: '#fdab3d', isDone: false },
    { id: 'col_3', label: 'En Proceso', color: '#00c875', isDone: false },
    { id: 'col_4', label: 'Finalizado', color: '#579bfc', isDone: true }
  ],
  celebrationImages: [],
  subjectLabel: 'Materia',
  currentView: 'table',
  colorRules: [],
  colorRulesEnabled: false,
  background: { type: 'default', value: null, opacity: 85, customImage: null },
  searchQuery: '',
  memberFilter: '',
  sortBy: null,
  nextId: 14
};

// ---- STORAGE ----
function readLocalPreferences(key) {
  try { return JSON.parse(localStorage.getItem(key) || 'null'); }
  catch { return null; }
}

function saveState() {
  const toSave = {
    currentView: state.currentView,
    sortBy: state.sortBy
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
}

function renderBoardSelector() {
  const selector = document.getElementById('board-selector');
  const options = state.boards.map((board) => new Option(
    board.is_archived
      ? `${board.name} (archivado)`
      : board.role === 'viewer' ? `${board.name} (solo lectura)` : board.name,
    board.id
  ));
  selector.replaceChildren(...(options.length
    ? options
    : [new Option('No hay tableros disponibles', '')]));
  selector.value = state.currentBoardId ? String(state.currentBoardId) : '';
  selector.disabled = state.boards.length === 0;
  const currentBoard = state.boards.find((board) => board.id === state.currentBoardId);
  const createButton = document.getElementById('btn-create-board');
  const creationWorkspace = currentBoard || state.creationWorkspace;
  createButton.disabled = !creationWorkspace || !['owner', 'admin'].includes(creationWorkspace.workspace_role);
  createButton.title = createButton.disabled
    ? 'Tu rol no permite crear tableros en este espacio'
    : 'Crear tablero';
  applyBoardPermissions();
}

function canWriteCurrentBoard() {
  const board = state.boards.find((candidate) => candidate.id === state.currentBoardId);
  return Boolean(board && !board.is_archived && ['owner', 'admin', 'member'].includes(board.role));
}

function applyBoardPermissions() {
  const canWrite = canWriteCurrentBoard();
  const board = state.boards.find((candidate) => candidate.id === state.currentBoardId);
  const canAdminister = Boolean(board && ['owner', 'admin'].includes(board.role));
  ['btn-add-column', 'btn-bg-settings', 'btn-conditional-color', 'btn-manage-subjects', 'btn-manage-labels'].forEach((id) => {
    const control = document.getElementById(id);
    if (!control) return;
    control.disabled = !canWrite;
    if (!canWrite) control.title = 'Tablero disponible en modo de solo lectura';
  });
  ['detail-btn-edit', 'detail-btn-delete'].forEach((id) => {
    const control = document.getElementById(id);
    if (control) control.disabled = !canWrite;
  });
  const transferButton = document.getElementById('detail-btn-transfer');
  if (transferButton) {
    const hasWritableDestination = state.boards.some((candidate) => (
      !candidate.is_archived && ['owner', 'admin', 'member'].includes(candidate.role)
    ));
    transferButton.disabled = !board || !hasWritableDestination;
    transferButton.title = transferButton.disabled
      ? 'Necesitas acceso de edición a un tablero de destino'
      : 'Copiar o mover esta tarjeta';
  }
  const editButton = document.getElementById('btn-edit-board');
  const duplicateButton = document.getElementById('btn-duplicate-board');
  const archiveButton = document.getElementById('btn-toggle-board-archive');
  const boardMenuButton = document.getElementById('btn-board-menu');
  const menuEditButton = document.getElementById('board-menu-edit');
  const inviteButton = document.getElementById('btn-invite');
  const menuInviteButton = document.getElementById('board-menu-invite');
  const menuDuplicateButton = document.getElementById('board-menu-duplicate');
  const menuExportButton = document.getElementById('board-menu-export');
  const menuImportButton = document.getElementById('board-menu-import');
  const menuArchiveButton = document.getElementById('board-menu-archive');
  const menuDeleteButton = document.getElementById('board-menu-delete');
  if (menuDeleteButton) menuDeleteButton.disabled = board?.role !== 'owner';
  if (editButton) editButton.disabled = !canAdminister || board.is_archived;
  if (duplicateButton) {
    duplicateButton.disabled = !canAdminister
      || board.is_archived
      || !['owner', 'admin'].includes(board.workspace_role);
  }
  if (archiveButton) {
    archiveButton.disabled = !canAdminister;
    archiveButton.title = board?.is_archived ? 'Restaurar tablero' : 'Archivar tablero';
    archiveButton.setAttribute('aria-label', archiveButton.title);
    archiveButton.innerHTML = board?.is_archived
      ? '<i class="fas fa-box-open"></i>'
      : '<i class="fas fa-box-archive"></i>';
  }
  if (boardMenuButton) boardMenuButton.disabled = !board;
  if (menuEditButton) menuEditButton.disabled = !canAdminister || board.is_archived;
  if (inviteButton) {
    inviteButton.disabled = !board;
    inviteButton.title = canAdminister && !board.is_archived
      ? 'Compartir y administrar miembros'
      : 'Ver miembros del tablero';
  }
  if (menuInviteButton) menuInviteButton.disabled = !canAdminister || board.is_archived;
  if (menuDuplicateButton) {
    menuDuplicateButton.disabled = !canAdminister
      || board.is_archived
      || !['owner', 'admin'].includes(board.workspace_role);
  }
  if (menuExportButton) menuExportButton.disabled = !board;
  if (menuImportButton) {
    menuImportButton.disabled = !board || !['owner', 'admin'].includes(board.workspace_role);
    menuImportButton.title = menuImportButton.disabled
      ? 'Tu rol no permite crear tableros en este espacio'
      : 'Importar un tablero JSON en este espacio';
  }
  if (menuArchiveButton) {
    menuArchiveButton.disabled = !canAdminister;
    menuArchiveButton.innerHTML = board?.is_archived
      ? '<i class="fas fa-box-open"></i> Restaurar tablero'
      : '<i class="fas fa-box-archive"></i> Archivar tablero';
  }
}

async function loadBoards() {
  const response = await window.api.getBoards();
  state.boards = response.items;
  state.creationWorkspace = response.creation_workspace || null;
  const savedBoardId = Number(localStorage.getItem(CURRENT_BOARD_KEY));
  const savedBoard = state.boards.find((board) => board.id === savedBoardId);
  const firstActiveBoard = state.boards.find((board) => !board.is_archived);
  state.currentBoardId = (savedBoard || firstActiveBoard || state.boards[0])?.id || null;
  if (state.currentBoardId) {
    localStorage.setItem(CURRENT_BOARD_KEY, String(state.currentBoardId));
  } else {
    localStorage.removeItem(CURRENT_BOARD_KEY);
  }
  renderBoardSelector();
}

async function persistBoardSettings() {
  if (!state.currentBoardId) return;
  await Promise.all([
    window.api.updateSettings(state.currentBoardId, {
      background_type: state.background.type,
      background_value: state.background.value,
      background_opacity: state.background.opacity,
      custom_image_url: state.background.customImage,
      color_rules_enabled: state.colorRulesEnabled,
      last_view: state.currentView
    }),
    window.api.replaceColorRules(state.currentBoardId, state.colorRules.map((rule) => ({
      target: rule.target,
      column_name: rule.column,
      value_text: rule.value,
      color: rule.color
    })))
  ]);
}

const invitationRoleNames = Object.freeze({
  admin: 'Administrador',
  member: 'Miembro',
  viewer: 'Observador'
});

const invitationStatusNames = Object.freeze({
  pending: 'Pendiente',
  accepted: 'Aceptada',
  cancelled: 'Cancelada',
  expired: 'Vencida'
});

function createMemberAvatar(member) {
  if (member.avatar_url) {
    try {
      const avatarUrl = new URL(member.avatar_url);
      if (['http:', 'https:'].includes(avatarUrl.protocol)) {
        const image = document.createElement('img');
        image.className = 'member-avatar';
        image.src = avatarUrl.toString();
        image.alt = '';
        image.referrerPolicy = 'no-referrer';
        return image;
      }
    } catch (error) {
      // Use initials when the stored avatar URL is not valid.
    }
  }
  const initials = document.createElement('span');
  initials.className = 'member-avatar';
  initials.textContent = member.name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
  return initials;
}

function canManageBoardMember(board, member) {
  if (!board || member.is_current_user || member.role === 'owner') return false;
  if (board.role === 'owner') return true;
  return board.role === 'admin' && ['member', 'viewer'].includes(member.role);
}

function createMemberRoleControl(board, member) {
  const select = document.createElement('select');
  select.className = 'form-select member-role-select';
  select.dataset.memberAction = 'role';
  select.dataset.memberId = member.user_id;
  select.dataset.previousRole = member.role;
  const availableRoles = board.role === 'owner'
    ? ['admin', 'member', 'viewer']
    : ['member', 'viewer'];
  const roles = member.role === 'owner' ? ['owner'] : availableRoles;
  const roleLabels = { owner: 'Propietario', admin: 'Administrador', member: 'Miembro', viewer: 'Observador' };
  select.replaceChildren(...roles.map((role) => new Option(roleLabels[role], role)));
  select.value = member.role;
  select.disabled = !canManageBoardMember(board, member);
  select.setAttribute('aria-label', `Rol de ${member.name}`);
  return select;
}

function renderMemberList(members) {
  const list = document.getElementById('member-list');
  const board = state.boards.find((candidate) => candidate.id === state.currentBoardId);
  const rows = members.map((member) => {
    const row = document.createElement('article');
    row.className = 'member-row';
    row.appendChild(createMemberAvatar(member));

    const details = document.createElement('div');
    details.className = 'member-details';
    const name = document.createElement('strong');
    name.textContent = member.is_current_user ? `${member.name} (tú)` : member.name;
    const email = document.createElement('span');
    email.textContent = member.email;
    details.append(name, email);
    row.appendChild(details);

    const controls = document.createElement('div');
    controls.className = 'member-controls';
    controls.appendChild(createMemberRoleControl(board, member));
    if (board.role === 'owner' && !member.is_current_user && member.role !== 'owner') {
      const transfer = document.createElement('button');
      transfer.type = 'button';
      transfer.className = 'btn btn-ghost btn-sm';
      transfer.dataset.memberAction = 'transfer';
      transfer.dataset.memberId = member.user_id;
      transfer.dataset.memberName = member.name;
      transfer.setAttribute('aria-label', `Transferir propiedad a ${member.name}`);
      transfer.title = 'Transferir propiedad';
      transfer.innerHTML = '<i class="fas fa-crown"></i>';
      controls.appendChild(transfer);
    }
    if (canManageBoardMember(board, member)) {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'btn btn-ghost btn-sm';
      remove.dataset.memberAction = 'remove';
      remove.dataset.memberId = member.user_id;
      remove.dataset.memberName = member.name;
      remove.setAttribute('aria-label', `Retirar a ${member.name}`);
      remove.title = 'Retirar del tablero';
      remove.innerHTML = '<i class="fas fa-user-minus"></i>';
      controls.appendChild(remove);
    }
    row.appendChild(controls);
    return row;
  });
  list.replaceChildren(...rows);
}

async function loadMembers() {
  const list = document.getElementById('member-list');
  list.textContent = 'Cargando miembros...';
  try {
    const result = await window.api.getBoardMembers(state.currentBoardId);
    renderMemberList(result.items);
  } catch (error) {
    list.textContent = 'No se pudieron cargar los miembros.';
    showToast(error.message, 'error');
  }
}

function renderInvitationList(invitations) {
  const list = document.getElementById('invitation-list');
  if (invitations.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'invitation-empty';
    empty.textContent = 'Todavía no hay invitaciones para este tablero.';
    list.replaceChildren(empty);
    return;
  }

  const rows = invitations.map((invitation) => {
    const row = document.createElement('article');
    row.className = 'invitation-row';

    const details = document.createElement('div');
    details.className = 'invitation-details';
    const email = document.createElement('strong');
    email.textContent = invitation.delivery_method === 'link'
      ? `Enlace compartible #${invitation.id}`
      : invitation.email;
    const metadata = document.createElement('span');
    const expiresAt = new Date(invitation.expires_at).toLocaleDateString('es-EC');
    metadata.textContent = `${invitationRoleNames[invitation.role]} · ${invitationStatusNames[invitation.status]} · vence ${expiresAt}`;
    details.append(email, metadata);
    row.appendChild(details);

    if (['pending', 'expired'].includes(invitation.status)) {
      const actions = document.createElement('div');
      actions.className = 'invitation-actions';
      const resend = document.createElement('button');
      resend.type = 'button';
      resend.className = 'btn btn-ghost btn-sm';
      resend.dataset.invitationAction = 'resend';
      resend.dataset.invitationId = invitation.id;
      const invitationTarget = invitation.email || 'enlace compartible';
      resend.setAttribute(
        'aria-label',
        invitation.delivery_method === 'link'
          ? 'Regenerar enlace de invitación'
          : `Reenviar invitación a ${invitationTarget}`
      );
      resend.innerHTML = invitation.delivery_method === 'link'
        ? '<i class="fas fa-rotate"></i>'
        : '<i class="fas fa-paper-plane"></i>';
      const cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.className = 'btn btn-ghost btn-sm';
      cancel.dataset.invitationAction = 'cancel';
      cancel.dataset.invitationId = invitation.id;
      cancel.setAttribute('aria-label', `Cancelar invitación para ${invitationTarget}`);
      cancel.innerHTML = '<i class="fas fa-ban"></i>';
      actions.append(resend, cancel);
      row.appendChild(actions);
    }
    return row;
  });
  list.replaceChildren(...rows);
}

async function loadInvitations() {
  const list = document.getElementById('invitation-list');
  list.textContent = 'Cargando invitaciones...';
  try {
    const result = await window.api.getBoardInvitations(state.currentBoardId);
    renderInvitationList(result.items);
  } catch (error) {
    list.textContent = 'No se pudieron cargar las invitaciones.';
    showToast(error.message, 'error');
  }
}

async function openInvitationsModal() {
  const board = state.boards.find((candidate) => candidate.id === state.currentBoardId);
  if (!board) return;
  const canAdminister = !board.is_archived && ['owner', 'admin'].includes(board.role);
  document.getElementById('invitation-admin-section').classList.toggle('hidden', !canAdminister);
  document.getElementById('leave-board').classList.toggle('hidden', board.role === 'owner');
  document.getElementById('modal-invitations').classList.remove('hidden');
  document.getElementById('invitation-link-result').classList.add('hidden');
  document.getElementById('invitation-link-value').value = '';
  document.getElementById('modal-invitations-close').focus();
  await Promise.all([
    loadMembers(),
    canAdminister ? loadInvitations() : Promise.resolve()
  ]);
}

function closeInvitationsModal() {
  document.getElementById('modal-invitations').classList.add('hidden');
  document.getElementById('invitation-link-value').value = '';
  document.getElementById('invitation-link-result').classList.add('hidden');
}

function getInvitationOptions() {
  return {
    role: document.getElementById('invitation-role').value,
    expires_in_days: Number(document.getElementById('invitation-expiration').value)
  };
}

function showGeneratedInvitationLink(result) {
  const linkInput = document.getElementById('invitation-link-value');
  linkInput.value = result.invitation_url;
  document.getElementById('invitation-link-result').classList.remove('hidden');
}

async function generateInvitationLink() {
  const generateButton = document.getElementById('invitation-link-generate');
  generateButton.disabled = true;
  try {
    const result = await window.api.createBoardInvitation(state.currentBoardId, {
      delivery_method: 'link',
      ...getInvitationOptions()
    });
    showGeneratedInvitationLink(result);
    showToast(result.message, 'success');
    await loadInvitations();
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    generateButton.disabled = false;
  }
}

async function copyInvitationLink() {
  const linkInput = document.getElementById('invitation-link-value');
  if (!linkInput.value) return;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(linkInput.value);
    } else {
      linkInput.select();
      const copied = document.execCommand('copy');
      if (!copied) throw new Error('Clipboard unavailable');
    }
    showToast('Enlace copiado.', 'success');
  } catch (error) {
    linkInput.focus();
    linkInput.select();
    showToast('No se pudo copiar automáticamente. Copia el enlace seleccionado.', 'error');
  }
}

async function submitEmailInvitation(event) {
  event.preventDefault();
  const submitButton = document.getElementById('invitation-email-submit');
  const emailInput = document.getElementById('invitation-email');
  if (!emailInput.checkValidity()) {
    emailInput.reportValidity();
    return;
  }
  submitButton.disabled = true;
  try {
    const result = await window.api.createBoardInvitation(state.currentBoardId, {
      delivery_method: 'email',
      email: emailInput.value,
      ...getInvitationOptions()
    });
    showToast(result.message, 'success');
    emailInput.value = '';
    await loadInvitations();
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    submitButton.disabled = false;
  }
}

async function handleInvitationAction(event) {
  const button = event.target.closest('[data-invitation-action]');
  if (!button) return;
  const invitationId = Number(button.dataset.invitationId);
  button.disabled = true;
  try {
    if (button.dataset.invitationAction === 'resend') {
      const result = await window.api.resendBoardInvitation(
        state.currentBoardId,
        invitationId,
        getInvitationOptions().expires_in_days
      );
      if (result.invitation_url) showGeneratedInvitationLink(result);
      showToast(result.message, 'success');
    } else {
      const confirmed = await showConfirm('¿Quieres cancelar esta invitación? El enlace dejará de funcionar.');
      if (!confirmed) return;
      await window.api.cancelBoardInvitation(state.currentBoardId, invitationId);
      showToast('Invitación cancelada.', 'success');
    }
    await loadInvitations();
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    button.disabled = false;
  }
}

async function refreshMemberManagement() {
  await loadBoards();
  await loadMembers();
  const board = state.boards.find((candidate) => candidate.id === state.currentBoardId);
  const canAdminister = board && !board.is_archived && ['owner', 'admin'].includes(board.role);
  document.getElementById('invitation-admin-section').classList.toggle('hidden', !canAdminister);
  document.getElementById('leave-board').classList.toggle('hidden', board?.role === 'owner');
}

async function handleMemberAction(event) {
  const control = event.target.closest('[data-member-action]');
  if (!control) return;
  const memberId = Number(control.dataset.memberId);
  const action = control.dataset.memberAction;
  if ((action === 'role' && event.type !== 'change') || (action !== 'role' && event.type !== 'click')) {
    return;
  }
  control.disabled = true;
  try {
    if (action === 'role') {
      await window.api.updateBoardMemberRole(state.currentBoardId, memberId, control.value);
      showToast('Rol actualizado.', 'success');
      await loadMembers();
      return;
    }

    const memberName = control.dataset.memberName;
    if (action === 'remove') {
      const confirmed = await showConfirm(`¿Quieres retirar a ${memberName} de este tablero?`);
      if (!confirmed) return;
      const result = await window.api.removeBoardMember(state.currentBoardId, memberId);
      showToast(result.message, 'success');
      await loadMembers();
      return;
    }

    const confirmed = await showConfirm(
      `¿Transferir la propiedad a ${memberName}? Tú pasarás a ser administrador.`
    );
    if (!confirmed) return;
    const result = await window.api.transferBoardOwnership(state.currentBoardId, memberId);
    showToast(result.message, 'success');
    await refreshMemberManagement();
  } catch (error) {
    if (action === 'role') control.value = control.dataset.previousRole;
    showToast(error.message, 'error');
  } finally {
    control.disabled = false;
  }
}

async function leaveCurrentBoard() {
  const confirmed = await showConfirm('¿Quieres abandonar este tablero? Perderás el acceso compartido.');
  if (!confirmed) return;
  const leavingBoardId = state.currentBoardId;
  try {
    const result = await window.api.leaveBoard(leavingBoardId);
    closeInvitationsModal();
    localStorage.removeItem(CURRENT_BOARD_KEY);
    await loadBoards();
    await loadState();
    populateCatalogSelects();
    applyBackground();
    switchView(state.currentView, { persist: false });
    showToast(result.message, 'success');
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function persistCurrentView() {
  if (!state.currentBoardId || !canWriteCurrentBoard()) return;
  await window.api.updateSettings(state.currentBoardId, {
    background_type: state.background.type,
    background_value: state.background.value,
    background_opacity: state.background.opacity,
    custom_image_url: state.background.customImage,
    color_rules_enabled: state.colorRulesEnabled,
    last_view: state.currentView
  });
}

async function persistBoardSettingsOrRestore() {
  try {
    await persistBoardSettings();
  } catch (error) {
    console.error('Error saving board settings:', error);
    await loadState();
    applyBackground();
    refreshCurrentView();
    showToast(error.message || 'No se pudo guardar la configuración', 'error');
  }
}

let boardModalMode = 'create';

function openBoardModal(mode) {
  boardModalMode = mode;
  const board = state.boards.find((candidate) => candidate.id === state.currentBoardId);
  const isCreate = mode === 'create';
  const isDuplicate = mode === 'duplicate';
  document.getElementById('board-modal-title').textContent = isCreate
    ? 'Crear tablero'
    : isDuplicate ? 'Duplicar tablero' : 'Editar tablero';
  document.getElementById('board-name').value = isCreate
    ? ''
    : isDuplicate ? `${board.name} (copia)` : board.name;
  document.getElementById('board-description').value = isCreate ? '' : board.description;
  document.getElementById('board-visibility').value = isCreate ? 'private' : board.visibility;
  document.getElementById('board-description-group').classList.toggle('hidden', isDuplicate);
  document.getElementById('board-visibility-group').classList.toggle('hidden', isDuplicate);
  document.getElementById('board-copy-cards-group').classList.toggle('hidden', !isDuplicate);
  document.getElementById('board-copy-cards').checked = true;
  document.getElementById('modal-board-save').innerHTML = isCreate
    ? '<i class="fas fa-plus"></i> Crear tablero'
    : isDuplicate ? '<i class="fas fa-copy"></i> Duplicar tablero' : '<i class="fas fa-save"></i> Guardar cambios';
  document.getElementById('board-name').classList.remove('error');
  document.getElementById('modal-board').classList.remove('hidden');
  document.getElementById('board-name').focus();
}

function closeBoardModal() {
  document.getElementById('modal-board').classList.add('hidden');
}

async function loadAllProjectParticipants(boardId) {
  const participants = [];
  let offset = 0;
  let hasMore = true;
  while (hasMore) {
    const result = await window.api.getProjectParticipants(boardId, 100, offset);
    participants.push(...result.items);
    hasMore = result.pagination.has_more;
    offset += result.items.length;
    if (result.items.length === 0) break;
  }
  return participants;
}

function nullableProjectValue(elementId) {
  const value = document.getElementById(elementId).value.trim();
  return value || null;
}

function renderProjectParticipants(participants) {
  const container = document.getElementById('project-participant-list');
  document.getElementById('project-participant-count').textContent = `${participants.length} participante(s)`;
  if (participants.length === 0) {
    container.innerHTML = '<p class="empty-state">Todavía no hay participantes de proyecto.</p>';
    return;
  }
  container.innerHTML = participants.map((participant) => {
    const initials = participant.display_name.split(/\s+/).slice(0, 2)
      .map((part) => part[0]).join('').toLocaleUpperCase('es');
    const accountState = participant.linked_user_id
      ? `Cuenta vinculada · ${participant.email || 'sin correo visible'}`
      : (participant.email || 'Referencia externa sin cuenta');
    const assignments = [
      Number(participant.owner_count) ? `${Number(participant.owner_count)} responsable` : '',
      Number(participant.support_count) ? `${Number(participant.support_count)} apoyo` : '',
      Number(participant.reviewer_count) ? `${Number(participant.reviewer_count)} revisión` : ''
    ].filter(Boolean).join(' · ') || 'Sin tarjetas asignadas';
    return `<article class="project-participant"><span class="project-participant-avatar" aria-hidden="true">${escapeHtml(initials)}</span><div class="project-participant-details"><strong>${escapeHtml(participant.display_name)}</strong><span>${escapeHtml(participant.project_role)}</span><span>${escapeHtml(accountState)}</span><small>${escapeHtml(assignments)}</small></div></article>`;
  }).join('');
}

function populateProjectParticipantSelect(selectId, participants, selectedId) {
  const options = [new Option('Sin asignar', '')];
  options.push(...participants.map((participant) => new Option(
    `${participant.display_name} — ${participant.project_role}`,
    String(participant.id)
  )));
  const select = document.getElementById(selectId);
  select.replaceChildren(...options);
  select.value = selectedId ? String(selectedId) : '';
}

async function openProjectModal() {
  const board = state.boards.find((candidate) => candidate.id === state.currentBoardId);
  if (!board) return;
  document.getElementById('board-actions-dropdown').classList.remove('open');
  const modal = document.getElementById('modal-project');
  const status = document.getElementById('project-status');
  const form = document.getElementById('project-form');
  const saveButton = document.getElementById('modal-project-save');
  status.textContent = 'Cargando información…';
  status.dataset.type = 'loading';
  form.classList.add('hidden');
  saveButton.classList.add('hidden');
  modal.classList.remove('hidden');
  try {
    const [profile, participants] = await Promise.all([
      window.api.getBoardProject(board.id),
      loadAllProjectParticipants(board.id)
    ]);
    const settings = profile.settings || {};
    document.getElementById('project-name').value = settings.project_name || board.name;
    document.getElementById('project-organization').value = settings.organization || '';
    document.getElementById('project-methodology').value = settings.methodology || '';
    document.getElementById('project-course').value = settings.course || '';
    document.getElementById('project-group').value = settings.group_name || '';
    document.getElementById('project-start').value = settings.project_start || '';
    document.getElementById('project-end').value = settings.project_end || '';
    document.getElementById('project-currency').value = settings.currency || 'USD';
    document.getElementById('project-timezone').value = settings.timezone || getUserTimezone();
    document.getElementById('project-hours').value = Number(settings.hours_per_workday) || 8;
    document.getElementById('project-weekends').checked = settings.weekends_non_working ?? true;
    document.getElementById('project-snapshot-date').value = settings.status_snapshot_date || '';
    document.getElementById('project-snapshot-purpose').value = settings.status_snapshot_purpose || '';
    const workDays = new Set(settings.work_days || ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']);
    document.querySelectorAll('[name="project-workday"]').forEach((input) => {
      input.checked = workDays.has(input.value);
    });
    populateProjectParticipantSelect(
      'project-manager',
      participants,
      settings.project_manager_participant_id
    );
    populateProjectParticipantSelect(
      'project-reviewer',
      participants,
      settings.reviewer_participant_id
    );
    renderProjectParticipants(participants);
    form.querySelectorAll('input, textarea, select').forEach((control) => {
      control.disabled = !profile.can_edit;
    });
    saveButton.classList.toggle('hidden', !profile.can_edit);
    status.textContent = settings.source_format
      ? `Información importada desde ${settings.source_format} ${settings.source_version || ''}.`
      : (profile.can_edit ? 'Completa o actualiza la información del proyecto.' : 'Información de solo lectura.');
    status.dataset.type = 'success';
    form.classList.remove('hidden');
  } catch (error) {
    status.textContent = error.message || 'No se pudo cargar la información del proyecto.';
    status.dataset.type = 'error';
  }
}

function closeProjectModal() {
  document.getElementById('modal-project').classList.add('hidden');
}

async function saveProject() {
  const board = state.boards.find((candidate) => candidate.id === state.currentBoardId);
  if (!board) return;
  const projectName = document.getElementById('project-name').value.trim();
  const workDays = [...document.querySelectorAll('[name="project-workday"]:checked')]
    .map((input) => input.value);
  if (!projectName) {
    showToast('Escribe el nombre del proyecto.', 'error');
    document.getElementById('project-name').focus();
    return;
  }
  if (workDays.length === 0) {
    showToast('Selecciona al menos un día laborable.', 'error');
    return;
  }
  const selectedParticipantId = (elementId) => {
    const value = document.getElementById(elementId).value;
    return value ? Number(value) : null;
  };
  const payload = {
    project_name: projectName,
    organization: nullableProjectValue('project-organization'),
    course: nullableProjectValue('project-course'),
    group_name: nullableProjectValue('project-group'),
    methodology: nullableProjectValue('project-methodology'),
    project_start: nullableProjectValue('project-start'),
    project_end: nullableProjectValue('project-end'),
    currency: document.getElementById('project-currency').value.trim().toUpperCase(),
    timezone: document.getElementById('project-timezone').value.trim(),
    work_days: workDays,
    hours_per_workday: Number(document.getElementById('project-hours').value),
    weekends_non_working: document.getElementById('project-weekends').checked,
    status_snapshot_date: nullableProjectValue('project-snapshot-date'),
    status_snapshot_purpose: nullableProjectValue('project-snapshot-purpose'),
    project_manager_participant_id: selectedParticipantId('project-manager'),
    reviewer_participant_id: selectedParticipantId('project-reviewer')
  };
  const saveButton = document.getElementById('modal-project-save');
  saveButton.disabled = true;
  try {
    await window.api.updateBoardProject(board.id, payload);
    closeProjectModal();
    showToast('Información del proyecto guardada.', 'success');
  } catch (error) {
    showToast(error.message || 'No se pudo guardar la información del proyecto.', 'error');
  } finally {
    saveButton.disabled = false;
  }
}

const customFieldTypeLabels = {
  text: 'Texto',
  number: 'Número',
  date: 'Fecha',
  select: 'Selección única',
  multi_select: 'Selección múltiple',
  currency: 'Moneda',
  member: 'Participante',
  members: 'Participantes'
};
let currentCustomFieldDefinitions = [];
let editingCustomFieldId = null;

function closeCustomFieldsModal() {
  document.getElementById('modal-custom-fields').classList.add('hidden');
  editingCustomFieldId = null;
}

function updateCustomFieldFormVisibility() {
  const type = document.getElementById('custom-field-type').value;
  document.getElementById('custom-field-options-group').classList.toggle(
    'hidden',
    !['select', 'multi_select'].includes(type)
  );
  document.querySelectorAll('.custom-field-limit').forEach((element) => {
    element.classList.toggle('hidden', !['number', 'currency'].includes(type));
  });
}

function resetCustomFieldForm(definition = null) {
  editingCustomFieldId = definition?.id || null;
  const form = document.getElementById('custom-field-form');
  form.reset();
  form.classList.remove('hidden');
  document.getElementById('custom-field-form-title').textContent = definition ? 'Editar campo' : 'Nuevo campo';
  document.getElementById('custom-field-name').value = definition?.name || '';
  document.getElementById('custom-field-type').value = definition?.field_type || 'text';
  document.getElementById('custom-field-type').disabled = Boolean(definition);
  document.getElementById('custom-field-required').checked = Boolean(definition?.is_required);
  document.getElementById('custom-field-options').value = (definition?.options || [])
    .map((option) => option.option_value).join('\n');
  document.getElementById('custom-field-min').value = definition?.min_value ?? '';
  document.getElementById('custom-field-max').value = definition?.max_value ?? '';
  updateCustomFieldFormVisibility();
  document.getElementById('custom-field-name').focus();
}

function renderCustomFieldDefinitions(canManage) {
  const list = document.getElementById('custom-fields-list');
  document.getElementById('custom-field-add').classList.toggle('hidden', !canManage);
  if (currentCustomFieldDefinitions.length === 0) {
    list.innerHTML = '<p class="empty-state">Todavía no hay campos personalizados.</p>';
    return;
  }
  list.innerHTML = currentCustomFieldDefinitions.map((definition) => {
    const optionSummary = definition.options.length
      ? `<small>${escapeHtml(definition.options.map((option) => option.label).join(' · '))}</small>`
      : '';
    return `<article class="custom-field-definition" data-field-id="${definition.id}">
      <div><strong>${escapeHtml(definition.name)}</strong><span>${escapeHtml(customFieldTypeLabels[definition.field_type] || definition.field_type)}${definition.is_required ? ' · Obligatorio' : ''}</span>${optionSummary}</div>
      ${canManage ? `<div class="custom-field-definition-actions">
        <button type="button" data-action="edit" aria-label="Editar ${escapeAttribute(definition.name)}"><i class="fas fa-pen"></i></button>
        <button type="button" data-action="delete" aria-label="Eliminar ${escapeAttribute(definition.name)}"><i class="fas fa-trash-alt"></i></button>
      </div>` : ''}
    </article>`;
  }).join('');
}

async function openCustomFieldsModal() {
  document.getElementById('board-actions-dropdown').classList.remove('open');
  const modal = document.getElementById('modal-custom-fields');
  const status = document.getElementById('custom-fields-status');
  document.getElementById('custom-field-form').classList.add('hidden');
  status.textContent = 'Cargando campos…';
  status.dataset.type = 'loading';
  modal.classList.remove('hidden');
  try {
    const result = await window.api.getCustomFields(state.currentBoardId);
    currentCustomFieldDefinitions = result.items;
    renderCustomFieldDefinitions(result.can_manage);
    status.textContent = result.can_manage
      ? 'Puedes crear hasta 100 campos por tablero.'
      : 'Configuración de solo lectura.';
    status.dataset.type = 'success';
  } catch (error) {
    status.textContent = error.message || 'No se pudieron cargar los campos personalizados.';
    status.dataset.type = 'error';
  }
}

async function saveCustomFieldDefinition(event) {
  event.preventDefault();
  const type = document.getElementById('custom-field-type').value;
  const numberOrNull = (elementId) => {
    const value = document.getElementById(elementId).value;
    return value === '' ? null : Number(value);
  };
  const payload = {
    name: document.getElementById('custom-field-name').value.trim(),
    field_type: type,
    is_required: document.getElementById('custom-field-required').checked,
    options: ['select', 'multi_select'].includes(type)
      ? document.getElementById('custom-field-options').value.split('\n').map((value) => value.trim()).filter(Boolean)
      : [],
    min_value: ['number', 'currency'].includes(type) ? numberOrNull('custom-field-min') : null,
    max_value: ['number', 'currency'].includes(type) ? numberOrNull('custom-field-max') : null
  };
  try {
    if (editingCustomFieldId) {
      await window.api.updateCustomField(state.currentBoardId, editingCustomFieldId, payload);
      showToast('Campo personalizado actualizado.', 'success');
    } else {
      await window.api.createCustomField(state.currentBoardId, payload);
      showToast('Campo personalizado creado.', 'success');
    }
    await openCustomFieldsModal();
  } catch (error) {
    showToast(error.message || 'No se pudo guardar el campo personalizado.', 'error');
  }
}

const sprintStatusLabels = {
  planned: 'Planificado',
  active: 'Activo',
  in_review: 'En revisión',
  completed: 'Completado',
  cancelled: 'Cancelado'
};
let currentProjectSprints = [];
let editingSprintId = null;

function closeSprintsModal() {
  document.getElementById('modal-sprints').classList.add('hidden');
  editingSprintId = null;
}

function resetSprintForm(sprint = null) {
  editingSprintId = sprint?.id || null;
  const form = document.getElementById('sprint-form');
  form.reset();
  form.classList.remove('hidden');
  document.getElementById('sprint-form-title').textContent = sprint ? 'Editar sprint' : 'Nuevo sprint';
  document.getElementById('sprint-name').value = sprint?.name || '';
  document.getElementById('sprint-start').value = sprint?.start_date || '';
  document.getElementById('sprint-end').value = sprint?.end_date || '';
  document.getElementById('sprint-report-date').value = sprint?.report_date || '';
  document.getElementById('sprint-status').value = sprint?.status || 'planned';
  document.getElementById('sprint-type').value = sprint?.sprint_type || '';
  document.getElementById('sprint-report-name').value = sprint?.report_name || '';
  document.getElementById('sprint-currency').value = sprint?.financial_currency || 'USD';
  document.getElementById('sprint-planned-cost').value = sprint?.planned_cost ?? 0;
  document.getElementById('sprint-actual-cost').value = sprint?.actual_cost ?? 0;
  document.getElementById('sprint-amount-paid').value = sprint?.amount_paid ?? 0;
  document.getElementById('sprint-pending-payments').value = sprint?.pending_payments ?? 0;
  document.getElementById('sprint-financial-note').value = sprint?.financial_note || '';
  document.getElementById('sprint-name').focus();
}

function renderProjectSprints(canManage) {
  const list = document.getElementById('sprints-list');
  document.getElementById('sprint-add').classList.toggle('hidden', !canManage);
  if (currentProjectSprints.length === 0) {
    list.innerHTML = '<p class="empty-state">Todavía no hay sprints en este tablero.</p>';
    return;
  }
  list.innerHTML = currentProjectSprints.map((sprint) => `<article class="sprint-row" data-sprint-id="${sprint.id}">
    <div class="sprint-row-main">
      <strong>${escapeHtml(sprint.name)}</strong>
      <span>${escapeHtml(sprint.start_date)} — ${escapeHtml(sprint.end_date)} · ${escapeHtml(sprintStatusLabels[sprint.status] || sprint.status)}</span>
      <small>${Number(sprint.card_count)} tarjeta(s) · Informe: ${escapeHtml(sprint.report_name)}${sprint.financial_currency ? ` · Variación: ${escapeHtml(sprint.financial_currency)} ${Number(sprint.cost_variance || 0).toFixed(2)}` : ''}</small>
    </div>
    ${canManage ? `<div class="custom-field-definition-actions">
      <button type="button" data-action="edit" aria-label="Editar ${escapeAttribute(sprint.name)}"><i class="fas fa-pen"></i></button>
      <button type="button" data-action="delete" aria-label="Eliminar ${escapeAttribute(sprint.name)}"><i class="fas fa-trash-alt"></i></button>
    </div>` : ''}
  </article>`).join('');
}

async function openSprintsModal() {
  document.getElementById('board-actions-dropdown').classList.remove('open');
  const status = document.getElementById('sprints-status');
  document.getElementById('sprint-form').classList.add('hidden');
  status.textContent = 'Cargando sprints…';
  status.dataset.type = 'loading';
  document.getElementById('modal-sprints').classList.remove('hidden');
  try {
    const result = await window.api.getProjectSprints(state.currentBoardId);
    currentProjectSprints = result.items;
    renderProjectSprints(result.can_manage);
    status.textContent = result.can_manage
      ? 'Los sprints pueden asignarse a varias tarjetas.'
      : 'Planificación de solo lectura.';
    status.dataset.type = 'success';
  } catch (error) {
    status.textContent = error.message || 'No se pudieron cargar los sprints.';
    status.dataset.type = 'error';
  }
}

async function saveProjectSprint(event) {
  event.preventDefault();
  const payload = {
    name: document.getElementById('sprint-name').value.trim(),
    start_date: document.getElementById('sprint-start').value,
    end_date: document.getElementById('sprint-end').value,
    report_date: document.getElementById('sprint-report-date').value,
    sprint_type: document.getElementById('sprint-type').value.trim(),
    report_name: document.getElementById('sprint-report-name').value.trim(),
    status: document.getElementById('sprint-status').value
  };
  const financial = {
    currency: document.getElementById('sprint-currency').value.trim().toUpperCase(),
    planned_cost: Number(document.getElementById('sprint-planned-cost').value),
    actual_cost: Number(document.getElementById('sprint-actual-cost').value),
    amount_paid: Number(document.getElementById('sprint-amount-paid').value),
    pending_payments: Number(document.getElementById('sprint-pending-payments').value),
    note: document.getElementById('sprint-financial-note').value.trim() || null
  };
  try {
    let savedSprint;
    if (editingSprintId) {
      savedSprint = await window.api.updateProjectSprint(state.currentBoardId, editingSprintId, payload);
      showToast('Sprint actualizado.', 'success');
    } else {
      savedSprint = await window.api.createProjectSprint(state.currentBoardId, payload);
      showToast('Sprint creado.', 'success');
    }
    await window.api.updateSprintFinancial(state.currentBoardId, savedSprint.id, financial);
    await openSprintsModal();
  } catch (error) {
    showToast(error.message || 'No se pudo guardar el sprint.', 'error');
  }
}

const resourceTypeLabels = {
  human: 'Humano',
  hardware: 'Equipo o infraestructura',
  software: 'Software o tecnología',
  service: 'Servicio',
  economic: 'Económico u operativo'
};
let currentProjectResources = [];
let editingResourceId = null;

function closeResourcesModal() {
  document.getElementById('modal-resources').classList.add('hidden');
  editingResourceId = null;
}

function resetResourceForm(resource = null) {
  editingResourceId = resource?.id || null;
  const form = document.getElementById('resource-form');
  form.reset();
  form.classList.remove('hidden');
  document.getElementById('resource-form-title').textContent = resource ? 'Editar recurso' : 'Nuevo recurso';
  document.getElementById('resource-name').value = resource?.name || '';
  document.getElementById('resource-type').value = resource?.resource_type || 'service';
  document.getElementById('resource-cost-model').value = resource?.cost_model || '';
  document.getElementById('resource-critical').checked = Boolean(resource?.is_critical);
  document.getElementById('resource-name').focus();
}

function renderProjectResources(canManage) {
  const list = document.getElementById('resources-list');
  document.getElementById('resource-add').classList.toggle('hidden', !canManage);
  if (currentProjectResources.length === 0) {
    list.innerHTML = '<p class="empty-state">Todavía no hay recursos en este tablero.</p>';
    return;
  }
  list.innerHTML = currentProjectResources.map((resource) => `<article class="sprint-row" data-resource-id="${resource.id}">
    <div class="sprint-row-main">
      <strong>${escapeHtml(resource.name)}${resource.is_critical ? ' · Crítico' : ''}</strong>
      <span>${escapeHtml(resourceTypeLabels[resource.resource_type] || resource.resource_type)} · ${Number(resource.card_count)} tarjeta(s)</span>
      <small>${escapeHtml(resource.cost_model || 'Sin modelo de costo')}</small>
    </div>
    ${canManage ? `<div class="custom-field-definition-actions">
      <button type="button" data-action="edit" aria-label="Editar ${escapeAttribute(resource.name)}"><i class="fas fa-pen"></i></button>
      <button type="button" data-action="delete" aria-label="Eliminar ${escapeAttribute(resource.name)}"><i class="fas fa-trash-alt"></i></button>
    </div>` : ''}
  </article>`).join('');
}

async function openResourcesModal() {
  document.getElementById('board-actions-dropdown').classList.remove('open');
  const status = document.getElementById('resources-status');
  document.getElementById('resource-form').classList.add('hidden');
  status.textContent = 'Cargando recursos…';
  status.dataset.type = 'loading';
  document.getElementById('modal-resources').classList.remove('hidden');
  try {
    const result = await window.api.getProjectResources(state.currentBoardId);
    currentProjectResources = result.items;
    renderProjectResources(result.can_manage);
    status.textContent = result.can_manage ? 'Administra el catálogo del proyecto.' : 'Catálogo de solo lectura.';
    status.dataset.type = 'success';
  } catch (error) {
    status.textContent = error.message || 'No se pudieron cargar los recursos.';
    status.dataset.type = 'error';
  }
}

async function saveProjectResource(event) {
  event.preventDefault();
  const payload = {
    name: document.getElementById('resource-name').value.trim(),
    resource_type: document.getElementById('resource-type').value,
    cost_model: document.getElementById('resource-cost-model').value.trim() || null,
    is_critical: document.getElementById('resource-critical').checked
  };
  try {
    if (editingResourceId) {
      await window.api.updateProjectResource(state.currentBoardId, editingResourceId, payload);
      showToast('Recurso actualizado.', 'success');
    } else {
      await window.api.createProjectResource(state.currentBoardId, payload);
      showToast('Recurso creado.', 'success');
    }
    await openResourcesModal();
  } catch (error) {
    showToast(error.message || 'No se pudo guardar el recurso.', 'error');
  }
}

function closeProjectToolsModal() {
  document.getElementById('modal-project-tools').classList.add('hidden');
}

async function openProjectToolsModal() {
  document.getElementById('board-actions-dropdown').classList.remove('open');
  const status = document.getElementById('project-tools-status');
  status.textContent = 'Cargando vistas y reglas…';
  document.getElementById('modal-project-tools').classList.remove('hidden');
  try {
    const tools = await window.api.getProjectTools(state.currentBoardId);
    document.getElementById('project-views-list').innerHTML = tools.views.length
      ? tools.views.map((view) => `<button type="button" class="project-tool-card" data-view-id="${view.id}"><strong>${escapeHtml(view.name)}</strong><span>Abrir vista autorizada</span></button>`).join('')
      : '<p class="empty-state">No hay vistas configuradas.</p>';
    document.getElementById('project-policies-list').innerHTML = tools.policies.length
      ? tools.policies.map((policy) => `<article class="project-tool-card"><strong>${policy.policy_type === 'acceptance' ? 'Aceptación' : 'Evidencias'}</strong><span>Aplicación automática: desactivada</span></article>`).join('')
      : '<p class="empty-state">No hay políticas importadas.</p>';
    document.getElementById('automation-drafts-list').innerHTML = tools.automations.length
      ? tools.automations.map((automation) => `<article class="project-tool-card"><strong>${escapeHtml(automation.name)}</strong><span>Disparador: ${escapeHtml(automation.trigger_text)}</span><span>Acción propuesta: ${escapeHtml(automation.action_text)}</span><span>Estado: borrador desactivado</span></article>`).join('')
      : '<p class="empty-state">No hay automatizaciones en borrador.</p>';
    document.getElementById('project-view-results').innerHTML = '';
    status.textContent = 'Las vistas consultan únicamente tarjetas autorizadas del tablero.';
    status.dataset.type = 'success';
  } catch (error) {
    status.textContent = error.message || 'No se pudieron cargar las herramientas del proyecto.';
    status.dataset.type = 'error';
  }
}

async function openProjectView(viewId) {
  const results = document.getElementById('project-view-results');
  results.innerHTML = '<p class="detail-notes-empty">Cargando vista…</p>';
  try {
    const result = await window.api.getProjectViewCards(state.currentBoardId, viewId);
    results.innerHTML = `<strong>${escapeHtml(result.view.name)} · ${result.cards.length} tarjeta(s)</strong>${result.cards.length
      ? result.cards.map((card) => `<article class="project-tool-card"><strong>${escapeHtml(card.name)}</strong><span>${escapeHtml(card.list_name)}${card.acceptance_status ? ` · ${escapeHtml(acceptanceStatusLabels[card.acceptance_status] || card.acceptance_status)}` : ''}</span></article>`).join('')
      : '<p class="empty-state">No hay tarjetas para esta vista.</p>'}`;
  } catch (error) {
    results.innerHTML = `<p class="checklist-error">${escapeHtml(error.message || 'No se pudo abrir la vista.')}</p>`;
  }
}

async function saveBoard() {
  const currentBoard = state.boards.find((board) => board.id === state.currentBoardId);
  const nameInput = document.getElementById('board-name');
  const name = nameInput.value.trim();
  if (!name) {
    nameInput.classList.add('error');
    nameInput.focus();
    return;
  }

  const saveButton = document.getElementById('modal-board-save');
  saveButton.disabled = true;
  try {
    let board;
    if (boardModalMode === 'create') {
      board = await window.api.createBoard({
        workspace_id: (currentBoard || state.creationWorkspace).workspace_id,
        name,
        description: document.getElementById('board-description').value.trim(),
        visibility: document.getElementById('board-visibility').value
      });
      localStorage.setItem(CURRENT_BOARD_KEY, String(board.id));
    } else if (boardModalMode === 'duplicate') {
      board = await window.api.duplicateBoard(currentBoard.id, {
        name,
        include_cards: document.getElementById('board-copy-cards').checked
      });
      localStorage.setItem(CURRENT_BOARD_KEY, String(board.id));
    } else {
      board = await window.api.updateBoard(currentBoard.id, {
        name,
        description: document.getElementById('board-description').value.trim(),
        visibility: document.getElementById('board-visibility').value
      });
    }
    await loadBoards();
    await loadState();
    populateCatalogSelects();
    applyBackground();
    switchView(state.currentView, { persist: false });
    closeBoardModal();
    showToast(
      boardModalMode === 'create'
        ? 'Tablero creado'
        : boardModalMode === 'duplicate' ? 'Tablero duplicado' : 'Tablero actualizado',
      'success'
    );
  } catch (error) {
    console.error('Error saving board:', error);
    showToast(error.message || 'No se pudo guardar el tablero', 'error');
  } finally {
    saveButton.disabled = false;
  }
}

let boardDeletionSession = null;

function openBoardDeletionModal(board = state.boards.find((candidate) => candidate.id === state.currentBoardId)) {
  if (!board || board.role !== 'owner') return;
  boardDeletionSession = { id: board.id, name: board.name, busy: false, focus: document.activeElement };
  document.getElementById('board-delete-name').textContent = board.name;
  document.getElementById('board-delete-confirmation').value = '';
  document.getElementById('board-delete-status').textContent = '';
  document.getElementById('board-delete-submit').disabled = true;
  document.getElementById('modal-board-delete').classList.remove('hidden');
  document.getElementById('board-delete-confirmation').focus();
}

function closeBoardDeletionModal() {
  if (boardDeletionSession?.busy) return;
  const focus = boardDeletionSession?.focus;
  boardDeletionSession = null;
  document.getElementById('modal-board-delete').classList.add('hidden');
  if (focus?.isConnected) focus.focus();
}

async function submitBoardDeletion() {
  const session = boardDeletionSession;
  if (!session || session.busy || document.getElementById('board-delete-confirmation').value !== session.name) return;
  session.busy = true;
  document.getElementById('board-delete-submit').disabled = true;
  document.getElementById('board-delete-confirmation').disabled = true;
  document.getElementById('board-delete-status').textContent = 'Eliminando tablero…';
  try {
    await window.api.deleteBoard(session.id, session.name);
  } catch (error) {
    document.getElementById('board-delete-status').textContent = error.message || 'No se pudo eliminar el tablero. Puedes reintentar.';
    return;
  } finally {
    session.busy = false;
    document.getElementById('board-delete-confirmation').disabled = false;
    document.getElementById('board-delete-submit').disabled = document.getElementById('board-delete-confirmation').value !== session.name;
  }
  closeBoardDeletionModal();
  if (state.currentBoardId === session.id) localStorage.removeItem(CURRENT_BOARD_KEY);
  try {
    await loadBoards(); await loadState(); populateCatalogSelects(); applyBackground();
    switchView(state.currentView, { persist: false });
    if (typeof refreshArchivedBoards === 'function' && !document.getElementById('modal-archived-boards').classList.contains('hidden')) await refreshArchivedBoards();
    showToast('Tablero eliminado definitivamente. Sus archivos se limpiarán mediante el proceso programado.', 'success');
  } catch {
    showToast('El tablero se eliminó, pero no se pudo actualizar la vista. Recarga la página.', 'warning');
  }
}

async function toggleBoardArchive() {
  const board = state.boards.find((candidate) => candidate.id === state.currentBoardId);
  if (!board) return;
  const action = board.is_archived ? 'restaurar' : 'archivar';
  const confirmed = await showConfirmModal(`¿Quieres ${action} el tablero "${board.name}"?`);
  if (!confirmed) return;

  try {
    if (board.is_archived) await window.api.restoreBoard(board.id);
    else await window.api.archiveBoard(board.id);
    await loadBoards();
    await loadState();
    populateCatalogSelects();
    applyBackground();
    switchView(state.currentView, { persist: false });
    showToast(board.is_archived ? 'Tablero restaurado' : 'Tablero archivado', 'success');
  } catch (error) {
    console.error('Error changing board archive state:', error);
    showToast(error.message || 'No se pudo actualizar el tablero', 'error');
  }
}

const BOARD_IMPORT_MAX_BYTES = 4 * 1024 * 1024;
let boardImportState = { file: null, rawDocument: '', previewToken: null };
let boardImportPreviewSequence = 0;

function closeBoardImportGuide() {
  document.getElementById('modal-board-import-guide').classList.add('hidden');
  document.getElementById('board-import-guide-open').focus();
}

function openBoardImportGuide(topic = 'basics') {
  const guide = document.getElementById('modal-board-import-guide');
  guide.classList.remove('hidden');
  const section = document.getElementById(`board-import-guide-${topic}`)
    || document.getElementById('board-import-guide-basics');
  section?.scrollIntoView({ block: 'start' });
  document.getElementById('modal-board-import-guide-close').focus();
}

function showBoardImportError(error, fallbackMessage) {
  const status = document.getElementById('board-import-status');
  const helpButton = document.getElementById('board-import-error-help');
  status.textContent = error?.message || fallbackMessage;
  status.dataset.type = 'error';
  const topic = error?.helpTopic;
  helpButton.dataset.helpTopic = topic || '';
  helpButton.classList.toggle('hidden', !topic);
}

function resetBoardImport() {
  boardImportPreviewSequence += 1;
  boardImportState = { file: null, rawDocument: '', previewToken: null };
  document.getElementById('board-import-file').value = '';
  document.getElementById('board-import-status').textContent = '';
  document.getElementById('board-import-error-help').classList.add('hidden');
  document.getElementById('board-import-error-help').dataset.helpTopic = '';
  document.getElementById('board-import-preview').classList.add('hidden');
  document.getElementById('board-import-decisions').classList.add('hidden');
  document.getElementById('board-import-decisions').replaceChildren();
  document.getElementById('board-import-result').classList.add('hidden');
  document.getElementById('board-import-result').replaceChildren();
  document.getElementById('modal-board-import-confirm').disabled = true;
  document.getElementById('modal-board-import-confirm').title = '';
  document.getElementById('modal-board-import-confirm').classList.remove('hidden');
  document.getElementById('modal-board-import-close').disabled = false;
  document.getElementById('modal-board-import-cancel').disabled = false;
  document.getElementById('modal-board-import-cancel').textContent = 'Cancelar';
  document.getElementById('board-import-dropzone').classList.remove('hidden', 'is-dragging');
}

function openBoardImportModal() {
  const board = state.boards.find((candidate) => candidate.id === state.currentBoardId);
  if (!board || !['owner', 'admin'].includes(board.workspace_role)) {
    showToast('Tu rol no permite crear tableros en este espacio.', 'error');
    return;
  }
  resetBoardImport();
  document.getElementById('modal-board-import').classList.remove('hidden');
  document.getElementById('board-import-file').focus();
}

function closeBoardImportModal() {
  document.getElementById('modal-board-import').classList.add('hidden');
  resetBoardImport();
}

function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function renderBoardImportPreview(preview) {
  const countLabels = [
    ['Listas', preview.counts.lists],
    ['Tarjetas', preview.counts.cards],
    ['Etiquetas', preview.counts.labels],
    ['Elementos de checklist', preview.counts.checklistItems],
    ['Miembros vinculados', preview.counts.membersResolved],
    ['Miembros no encontrados', preview.counts.membersUnresolved],
    ['Checklists', preview.counts.checklists],
    ['Comentarios', preview.counts.comments],
    ['Adjuntos referenciados', preview.counts.attachmentsReferenced],
    ['Dependencias', preview.counts.dependencies],
    ['Campos personalizados', preview.counts.customFields],
    ['Recursos', preview.counts.resources],
    ['Asignaciones de recursos', preview.counts.resourceAssignments],
    ['Sprints', preview.counts.sprints],
    ['Entregables', preview.counts.deliverables],
    ['Tarjetas de control', preview.counts.controlCards],
    ['Participantes sin correo', preview.counts.membersWithoutEmail]
  ].filter(([, value]) => Number.isFinite(Number(value)));
  document.getElementById('board-import-preview-title').textContent = preview.proposedName;
  document.getElementById('board-import-file-info').textContent = `${preview.file.name} · ${formatFileSize(preview.file.sizeBytes)} · ${preview.sourceDateLabel || 'Exportado'} ${formatTimelineDate(preview.exportedAt)}`;
  document.getElementById('board-import-version').textContent = `${preview.formatLabel || 'Formato'} · ${preview.formatVersion}`;
  document.getElementById('board-import-detection').textContent = preview.detectionMessage || '';
  document.getElementById('board-import-counts').innerHTML = countLabels.map(([label, value]) => (
    `<div><dt>${escapeHtml(label)}</dt><dd>${Number(value)}</dd></div>`
  )).join('');
  const warningContainer = document.getElementById('board-import-warnings');
  warningContainer.classList.toggle('hidden', preview.warnings.length === 0);
  warningContainer.innerHTML = preview.warnings.length
    ? `<h4><i class="fas fa-triangle-exclamation" aria-hidden="true"></i> Revisa antes de importar</h4><ul>${preview.warnings.map((warning) => `<li>${escapeHtml(warning)}</li>`).join('')}</ul>`
    : '';
  const decisions = Array.isArray(preview.mappingDecisions) ? preview.mappingDecisions : [];
  const decisionContainer = document.getElementById('board-import-decisions');
  decisionContainer.classList.toggle('hidden', decisions.length === 0);
  decisionContainer.innerHTML = decisions.length
    ? `<h4>${escapeHtml(preview.mappingTitle || 'Decisiones pendientes de mapeo')}</h4>${decisions.map((decision) => `<div class="board-import-decision"><strong>${escapeHtml(decision.title)}</strong><p>${escapeHtml(decision.description)}</p><span>${decision.selectedOption ? `Aplicado: ${escapeHtml(decision.selectedOption)}` : `Opciones: ${decision.options.map((option) => escapeHtml(option)).join(' · ')}`}</span></div>`).join('')}`
    : '';
  document.getElementById('board-import-preview').classList.remove('hidden');
}

async function previewBoardImportFile(file) {
  const previewSequence = ++boardImportPreviewSequence;
  const board = state.boards.find((candidate) => candidate.id === state.currentBoardId);
  const status = document.getElementById('board-import-status');
  const confirmButton = document.getElementById('modal-board-import-confirm');
  boardImportState = { file: null, rawDocument: '', previewToken: null };
  document.getElementById('board-import-preview').classList.add('hidden');
  document.getElementById('board-import-error-help').classList.add('hidden');
  confirmButton.disabled = true;
  if (!file) return;
  if (!file.name.toLowerCase().endsWith('.json')) {
    status.textContent = 'Selecciona un archivo con extensión .json.';
    status.dataset.type = 'error';
    return;
  }
  if (file.size > BOARD_IMPORT_MAX_BYTES) {
    status.textContent = 'El archivo supera el límite de 4 MB.';
    status.dataset.type = 'error';
    return;
  }
  status.textContent = `Analizando ${file.name} (${formatFileSize(file.size)})…`;
  status.dataset.type = 'loading';
  try {
    const rawDocument = await file.text();
    const preview = await window.api.previewBoardImport(board.workspace_id, rawDocument, file);
    if (!preview || previewSequence !== boardImportPreviewSequence) return;
    boardImportState = { file, rawDocument, previewToken: preview.previewToken || null };
    status.textContent = preview.canImport
      ? (preview.warnings.length
        ? 'Archivo válido con advertencias. Revisa el resumen antes de confirmar.'
        : 'Archivo válido. Revisa el resumen antes de confirmar.')
      : (preview.previewOnlyReason || 'Formato reconocido únicamente para previsualización.');
    status.dataset.type = preview.warnings.length ? 'warning' : 'success';
    renderBoardImportPreview(preview);
    confirmButton.disabled = !preview.canImport;
    confirmButton.title = preview.canImport ? '' : (preview.previewOnlyReason || 'Importación no disponible');
  } catch (error) {
    if (previewSequence !== boardImportPreviewSequence) return;
    showBoardImportError(error, 'No se pudo analizar el archivo.');
  }
}

async function exportCurrentBoard() {
  if (!state.currentBoardId) return;
  document.getElementById('board-actions-dropdown').classList.remove('open');
  showToast('Preparando exportación…', 'info');
  try {
    const result = await window.api.downloadBoardExport(state.currentBoardId);
    if (!result) return;
    const objectUrl = URL.createObjectURL(result.blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = result.fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);
    showToast('Tablero exportado correctamente.', 'success');
  } catch (error) {
    showToast(error.message || 'No se pudo exportar el tablero.', 'error');
  }
}

async function confirmBoardImport() {
  const board = state.boards.find((candidate) => candidate.id === state.currentBoardId);
  const confirmButton = document.getElementById('modal-board-import-confirm');
  const cancelButton = document.getElementById('modal-board-import-cancel');
  const closeButton = document.getElementById('modal-board-import-close');
  const status = document.getElementById('board-import-status');
  if (!board || !boardImportState.previewToken) return;
  confirmButton.disabled = true;
  cancelButton.disabled = true;
  closeButton.disabled = true;
  status.textContent = 'Importando el tablero de forma segura…';
  status.dataset.type = 'loading';
  try {
    const result = await window.api.importBoard(
      board.workspace_id,
      boardImportState.rawDocument,
      boardImportState.file,
      boardImportState.previewToken
    );
    if (!result) return;
    localStorage.setItem(CURRENT_BOARD_KEY, String(result.board.id));
    await loadBoards();
    const resultContainer = document.getElementById('board-import-result');
    const createdSummary = [
      `${Number(result.counts.lists)} lista(s)`,
      `${Number(result.counts.cards)} tarjeta(s)`,
      `${Number(result.counts.labels)} etiqueta(s)`,
      `${Number(result.counts.checklists)} checklist(s)`,
      `${Number(result.counts.checklistItems)} elemento(s)`,
      `${Number(result.counts.membersLinked)} miembro(s) vinculado(s)`,
      `${Number(result.counts.membersSkipped)} miembro(s) omitido(s)`,
      `${Number(result.counts.privateFilesSkipped)} archivo(s) privado(s) omitido(s)`,
      ...(Number(result.counts.projectParticipants) > 0
        ? [`${Number(result.counts.projectParticipants)} participante(s) de proyecto conservado(s)`]
        : []),
      ...(Number(result.counts.projectAssignments) > 0
        ? [`${Number(result.counts.projectAssignments)} responsabilidad(es) conservada(s)`]
        : [])
    ];
    resultContainer.innerHTML = `<i class="fas fa-circle-check" aria-hidden="true"></i><div><h3>Tablero importado</h3><p><strong>${escapeHtml(result.board.name)}</strong> se creó correctamente.</p><ul>${createdSummary.map((summary) => `<li>${escapeHtml(summary)}</li>`).join('')}</ul>${result.warnings.length ? `<div class="board-import-result-warnings"><strong>Advertencias</strong><ul>${result.warnings.map((warning) => `<li>${escapeHtml(warning)}</li>`).join('')}</ul></div>` : ''}<button class="btn btn-accent btn-sm" id="board-import-open" type="button">Abrir tablero importado</button></div>`;
    resultContainer.classList.remove('hidden');
    document.getElementById('board-import-preview').classList.add('hidden');
    document.getElementById('board-import-dropzone').classList.add('hidden');
    confirmButton.classList.add('hidden');
    cancelButton.disabled = false;
    closeButton.disabled = false;
    document.getElementById('modal-board-import-cancel').textContent = 'Cerrar';
    status.textContent = '';
    document.getElementById('board-import-open').addEventListener('click', async () => {
      await loadState();
      populateCatalogSelects();
      applyBackground();
      switchView(state.currentView, { persist: false });
      closeBoardImportModal();
      showToast('Tablero importado y abierto.', 'success');
    });
  } catch (error) {
    showBoardImportError(error, 'No se pudo importar el tablero.');
    confirmButton.disabled = false;
    cancelButton.disabled = false;
    closeButton.disabled = false;
  }
}

async function loadState() {
  try {
    // Show a small loading indicator if possible, or just wait
    console.log("Cargando datos desde la API...");

    if (!state.currentBoardId) {
      state.tasks = [];
      state.columns = [];
      state.subjects = [];
      state.priorities = [];
      state.members = [];
      state.labels = [];
      state.background = { type: 'default', value: null, opacity: 85, customImage: null };
      state.colorRules = [];
      state.colorRulesEnabled = false;
      state.subjects = [];
      state.priorities = [];
      return;
    }

    const [tasksRes, columnsRes, subjectsRes, prioritiesRes, labelsRes, settingsRes, membersRes] = await Promise.all([
      window.api.getTasks(state.currentBoardId),
      window.api.getColumns(state.currentBoardId),
      window.api.getSubjects(state.currentBoardId),
      window.api.getPriorities(state.currentBoardId),
      window.api.getLabels(state.currentBoardId),
      window.api.getSettings(state.currentBoardId),
      loadAllBoardMembers(state.currentBoardId)
    ]);

    // Update global mappings if needed (or just use them directly)
    state.columns = columnsRes.map(c => ({
      id: c.id,
      label: c.name,
      color: c.color,
      isDone: c.is_done,
      positionOrder: c.position_order
    }));

    state.subjects = subjectsRes;
    state.priorities = prioritiesRes;
    state.labels = labelsRes;
    state.members = membersRes;
    populateMemberFilter();

    const preferences = settingsRes.preferences;
    state.background = preferences ? {
      type: preferences.background_type,
      value: preferences.background_value,
      opacity: preferences.background_opacity,
      customImage: preferences.custom_image_url,
      x: preferences.background_x ?? 50,
      y: preferences.background_y ?? 50,
      zoom: preferences.background_zoom ?? 100
    } : { type: 'default', value: null, opacity: 85, customImage: null };
    state.colorRules = settingsRes.color_rules.map((rule) => ({
      target: rule.target,
      column: rule.column_name,
      value: rule.value_text,
      color: rule.color
    }));
    state.colorRulesEnabled = preferences?.color_rules_enabled || false;
    state.currentView = preferences?.last_view || 'table';

    // We could overwrite the constants, but let's keep it simple
    // Map backend tasks to frontend structure
    state.tasks = tasksRes.map(t => ({
      id: t.id,
      name: t.name,
      description: t.description || t.notes || '',
      notes: t.description || t.notes || '',
      materia: t.subject_name || '',
      estado: t.column_name || '',
      priority: t.priority_name || '',
      fecha: t.due_at || (t.due_date ? t.due_date.split('T')[0] : ''),
      startAt: t.start_at || null,
      dueAt: t.due_at || null,
      timezone: t.timezone || null,
      reminderMinutesBefore: t.reminder_minutes_before,
      isCompleted: Boolean(t.completed_at),
      completedAt: t.completed_at || null,
      coverColor: safeColor(t.cover_color, null),
      coverAttachmentId: t.cover_attachment_id ? Number(t.cover_attachment_id) : null,
      coverUrl: t.cover_url || null,
      addressText: t.address_text || '',
      locationName: t.location_name || '',
      placeId: t.place_id || null,
      latitude: t.latitude === null || t.latitude === undefined ? null : Number(t.latitude),
      longitude: t.longitude === null || t.longitude === undefined ? null : Number(t.longitude),
      labels: Array.isArray(t.labels) ? t.labels : [],
      members: Array.isArray(t.members) ? t.members : [],
      checklistTotal: Number(t.checklist_total) || 0,
      checklistCompleted: Number(t.checklist_completed) || 0,
      commentCount: Number(t.comment_count) || 0,
      attachmentCount: Number(t.attachment_count) || 0,
      legacyAssignee: t.assignee || '',
      designado: Array.isArray(t.members) && t.members.length
        ? t.members.map((member) => member.name).join(', ')
        : t.assignee || '',
      columnId: t.column_id,
      positionOrder: t.position_order
    }));

    state.subjectLabel = settingsRes.subject_label ?? (await window.api.getSubjectSettings(state.currentBoardId)).label;
    applySubjectLabel();
    // Local storage now contains only disposable view preferences.
    const parsed = readLocalPreferences(STORAGE_KEY);
    if (parsed) {
      if (!preferences) state.currentView = parsed.currentView || 'table';
      state.sortBy = parsed.sortBy || null;
    }
    applySort();
  } catch (e) {
    console.error('Error loading state from API:', e);
    showToast('Error de conexión al cargar datos', 'error');
    throw e;
  }
}

async function loadAllBoardMembers(boardId) {
  const members = [];
  let offset = 0;
  let hasMore = true;
  while (hasMore) {
    const result = await window.api.getBoardMembers(boardId, 100, offset);
    members.push(...result.items);
    hasMore = result.pagination.has_more;
    offset += result.items.length;
    if (result.items.length === 0) break;
  }
  return members;
}

function populateMemberFilter() {
  const select = document.getElementById('member-filter');
  const previousValue = state.memberFilter;
  const currentMember = state.members.find((member) => member.is_current_user);
  const options = [new Option('Todas las personas', '')];
  if (currentMember) options.push(new Option('Mis tarjetas', 'me'));
  options.push(...state.members.map((member) => new Option(member.name, String(member.user_id))));
  select.replaceChildren(...options);
  const valueExists = [...select.options].some((option) => option.value === previousValue);
  state.memberFilter = valueExists ? previousValue : '';
  select.value = state.memberFilter;
}

// ---- FORMAT HELPERS ----
function formatDate(dateStr) {
  if (!dateStr) return '';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
    ? new Date(`${dateStr}T00:00:00`)
    : new Date(dateStr);
  return new Intl.DateTimeFormat('es', {
    day: 'numeric',
    month: 'short',
    ...(String(dateStr).includes('T') ? { hour: '2-digit', minute: '2-digit' } : {})
  }).format(date);
}

function getUserTimezone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

function toLocalDateTimeInput(value) {
  if (!value) return '';
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function toUtcDateTime(value) {
  return value ? new Date(value).toISOString() : null;
}

function formatReminder(minutes) {
  const labels = {
    0: 'Al vencer',
    15: '15 minutos antes',
    60: '1 hora antes',
    1440: '1 día antes',
    10080: '1 semana antes'
  };
  return labels[minutes] || `${minutes} minutos antes`;
}

function getMateriaColor(m) {
  const subj = state.subjects?.find(s => s.name === m);
  return safeColor(subj?.color, '#555878');
}
function getEstadoColor(e) {
  const col = state.columns.find(c => c.label === e);
  return safeColor(col?.color, '#555878');
}
function getPriorityColor(p) {
  const prio = state.priorities?.find(pr => pr.name === p);
  return safeColor(prio?.color, '#555878');
}

function getMemberInitials(name) {
  return String(name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] || '')
    .join('')
    .toUpperCase() || '?';
}

function getSafeAvatarUrl(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url.toString() : null;
  } catch (error) {
    return null;
  }
}

function renderTaskMemberAvatars(task, limit = 3) {
  if (!task.members?.length) {
    return task.legacyAssignee
      ? `<span class="legacy-assignee" title="Responsable histórico">${escapeHtml(task.legacyAssignee)}</span>`
      : '<span class="unassigned-label">Sin asignar</span>';
  }
  const visibleMembers = task.members.slice(0, limit);
  const avatars = visibleMembers.map((member) => {
    const avatarUrl = getSafeAvatarUrl(member.avatar_url);
    const title = escapeAttribute(`${member.name} (${member.email})`);
    return avatarUrl
      ? `<img class="task-member-avatar" src="${escapeAttribute(avatarUrl)}" alt="" title="${title}" referrerpolicy="no-referrer">`
      : `<span class="task-member-avatar" title="${title}">${escapeHtml(getMemberInitials(member.name))}</span>`;
  });
  if (task.members.length > limit) {
    avatars.push(`<span class="task-member-avatar task-member-more" title="${task.members.length - limit} responsables adicionales">+${task.members.length - limit}</span>`);
  }
  return `<span class="task-member-avatars" aria-label="${escapeAttribute(task.designado)}">${avatars.join('')}</span>`;
}

function renderTaskMemberPicker(containerId, selectedMemberIds = []) {
  const container = document.getElementById(containerId);
  const selected = new Set(selectedMemberIds.map(Number));
  if (state.members.length === 0) {
    container.textContent = 'No hay miembros disponibles.';
    return;
  }
  const options = state.members.map((member) => {
    const label = document.createElement('label');
    label.className = 'task-member-option';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.value = member.user_id;
    checkbox.checked = selected.has(member.user_id);
    const avatar = document.createElement('span');
    avatar.className = 'task-member-avatar';
    avatar.textContent = getMemberInitials(member.name);
    const text = document.createElement('span');
    text.className = 'task-member-option-text';
    const name = document.createElement('strong');
    name.textContent = member.is_current_user ? `${member.name} (tú)` : member.name;
    const email = document.createElement('small');
    email.textContent = member.email;
    text.append(name, email);
    label.append(checkbox, avatar, text);
    return label;
  });
  container.replaceChildren(...options);
}

function getSelectedTaskMemberIds(containerId) {
  return [...document.querySelectorAll(`#${containerId} input[type="checkbox"]:checked`)]
    .map((checkbox) => Number(checkbox.value));
}

function haveSameTaskMembers(taskMembers, memberIds) {
  const currentIds = taskMembers.map((member) => member.user_id).sort((left, right) => left - right);
  const nextIds = [...memberIds].sort((left, right) => left - right);
  return currentIds.length === nextIds.length
    && currentIds.every((memberId, index) => memberId === nextIds[index]);
}

function renderTaskLabels(task, limit = 4) {
  if (!task.labels?.length) return '';
  const visibleLabels = task.labels.slice(0, limit).map((label) => (
    `<span class="task-label" style="--label-color:${safeColor(label.color, '#555878')}" title="${escapeAttribute(label.name)}">${escapeHtml(label.name)}</span>`
  ));
  if (task.labels.length > limit) {
    visibleLabels.push(`<span class="task-label task-label-more">+${task.labels.length - limit}</span>`);
  }
  return `<span class="task-labels">${visibleLabels.join('')}</span>`;
}

function renderChecklistProgressBadge(task) {
  if (!task.checklistTotal) return '';
  const isComplete = task.checklistCompleted === task.checklistTotal;
  return `<span class="checklist-progress-badge ${isComplete ? 'is-complete' : ''}" title="Progreso de checklist"><i class="fas fa-check-square"></i> ${task.checklistCompleted}/${task.checklistTotal}</span>`;
}

function renderCommentCountBadge(task) {
  if (!task.commentCount) return '';
  return `<button type="button" class="comment-count-badge" data-id="${task.id}" aria-label="Abrir ${task.commentCount} comentarios"><i class="far fa-comment"></i> ${task.commentCount}</button>`;
}

function renderTaskLabelPicker(containerId, selectedLabelIds = []) {
  const container = document.getElementById(containerId);
  const selected = new Set(selectedLabelIds.map(Number));
  if (state.labels.length === 0) {
    container.innerHTML = '<span class="empty-picker">No hay etiquetas. Crea la primera para este tablero.</span>';
    return;
  }
  const options = state.labels.map((label) => {
    const option = document.createElement('label');
    option.className = 'task-label-option';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.value = label.id;
    checkbox.checked = selected.has(label.id);
    const color = document.createElement('span');
    color.className = 'task-label-color';
    color.style.backgroundColor = safeColor(label.color, '#555878');
    const name = document.createElement('span');
    name.textContent = label.name;
    option.append(checkbox, color, name);
    return option;
  });
  container.replaceChildren(...options);
}

function getSelectedTaskLabelIds(containerId) {
  return [...document.querySelectorAll(`#${containerId} input[type="checkbox"]:checked`)]
    .map((checkbox) => Number(checkbox.value));
}

// ---- TOAST NOTIFICATIONS ----
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  const icon = type === 'success' ? 'fa-check-circle' : type === 'error' ? 'fa-exclamation-circle' : 'fa-info-circle';
  const iconElement = document.createElement('i');
  iconElement.className = `fas ${icon}`;
  const messageElement = document.createElement('span');
  messageElement.textContent = String(message);
  toast.append(iconElement, messageElement);
  container.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('toast-exit');
    setTimeout(() => toast.remove(), 300);
  }, 2500);
}

// ---- CUSTOM CONFIRM MODAL ----
function showConfirmModal(message) {
  return new Promise((resolve) => {
    const modal = document.getElementById('modal-confirm');
    const msgEl = document.getElementById('modal-confirm-message');
    const btnCancel = document.getElementById('modal-confirm-cancel');
    const btnYes = document.getElementById('modal-confirm-yes');
    const previousFocus = document.activeElement;
    
    msgEl.textContent = message;
    modal.classList.remove('hidden');
    
    // Clean up event listeners after response
    const cleanup = () => {
      modal.classList.add('hidden');
      btnCancel.removeEventListener('click', onCancel);
      btnYes.removeEventListener('click', onYes);
      modal.removeEventListener('click', onBackdrop);
      document.removeEventListener('keydown', onKeydown, true);
      if (previousFocus?.isConnected) previousFocus.focus();
    };
    
    const onCancel = () => { cleanup(); resolve(false); };
    const onYes = () => { cleanup(); resolve(true); };
    const onBackdrop = (event) => { if (event.target === modal) onCancel(); };
    const onKeydown = (event) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); onCancel(); }
      if (event.key === 'Tab') {
        event.preventDefault();
        (document.activeElement === btnCancel ? btnYes : btnCancel).focus();
      }
    };
    
    btnCancel.addEventListener('click', onCancel);
    btnYes.addEventListener('click', onYes);
    modal.addEventListener('click', onBackdrop);
    document.addEventListener('keydown', onKeydown, true);
    btnCancel.focus();
  });
}

// ---- RENDER TABLE ----
function renderTable() {
  const tbody = document.getElementById('table-body');
  const tasks = getFilteredTasks();
  const canWrite = canWriteCurrentBoard();

  if (tasks.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="8" class="empty-state">No hay tareas en este tablero.</td>
      </tr>`;
    return;
  }

  tbody.innerHTML = tasks.map(task => {
    const materiaColor = getMateriaColor(task.materia);
    const estadoColor = getEstadoColor(task.estado);
    const priorityColor = getPriorityColor(task.priority);
    const prio = state.priorities?.find(p => p.name === task.priority);
    const priorityIcon = prio ? prio.icon : '';
    const rowStyle = getConditionalRowStyle(task);

    return `
      <tr data-id="${task.id}" style="${rowStyle}">
        <td class="cell-checkbox"><input type="checkbox" data-id="${task.id}"></td>
        <td class="cell-name">
          <i class="fas ${task.isCompleted ? 'fa-check-circle task-completed-icon' : 'fa-file-alt'} task-icon"></i>
          ${task.coverUrl
            ? `<img class="table-cover-image" loading="lazy" decoding="async" src="${escapeAttribute(task.coverUrl)}" alt="" title="Portada de imagen">`
            : task.coverColor ? `<span class="table-cover-color" style="background:${task.coverColor};" title="Portada de color"></span>` : ''}
          <span class="task-name-content">
            <span class="task-text" title="${escapeAttribute(task.name)}">${escapeHtml(task.name)}</span>
            ${renderTaskLabels(task, 3)}
            ${renderChecklistProgressBadge(task)}
            ${renderCommentCountBadge(task)}
            ${task.addressText ? `<i class="fas fa-map-marker-alt task-location-indicator" title="${escapeAttribute(task.addressText)}" aria-label="Tiene ubicación"></i>` : ''}
          </span>
        </td>
        <td class="cell-colored" data-field="materia" data-id="${task.id}">
          <div class="cell-badge ${!task.materia ? 'empty-badge' : ''}" style="background:${task.materia ? materiaColor : ''};">
            ${task.materia ? escapeHtml(task.materia) : '—'}
          </div>
        </td>
        <td class="cell-colored" data-field="estado" data-id="${task.id}">
          <div class="cell-badge" style="background:${estadoColor};">${escapeHtml(task.estado)}</div>
        </td>
        <td class="cell-colored" data-field="priority" data-id="${task.id}">
          <div class="cell-badge" style="background:${priorityColor};">${escapeHtml(priorityIcon)} ${escapeHtml(task.priority)}</div>
        </td>
        <td class="cell-fecha">${formatDate(task.fecha)}</td>
        <td class="cell-members">${renderTaskMemberAvatars(task, 4)}</td>
        <td style="text-align:center;">
          <button style="background:none;border:none;color:var(--text-muted);cursor:pointer;font-size:12px;" title="Eliminar" onclick="deleteTask(${task.id})" ${canWrite ? '' : 'disabled'}>
            <i class="fas fa-trash-alt"></i>
          </button>
        </td>
      </tr>`;
  }).join('');

  applyConditionalCellStyles();
}

// ---- RENDER KANBAN ----
function renderKanban() {
  const board = document.getElementById('kanban-board');
  const tasks = getFilteredTasks();
  const canWrite = canWriteCurrentBoard();

  if (state.columns.length === 0) {
    board.innerHTML = '<div class="empty-state">Este tablero todavía no tiene columnas.</div>';
    return;
  }

  board.innerHTML = state.columns.map(col => {
    const columnTasks = tasks.filter(t => t.estado === col.label);

    const cardsHtml = columnTasks.map(task => {
      const priorityColor = getPriorityColor(task.priority);
      const materiaColor = getMateriaColor(task.materia);
      const prio = state.priorities?.find(p => p.name === task.priority);
      const priorityIcon = prio ? prio.icon : '';
      const cardStyle = getConditionalCardStyle(task);

      const hasDescription = task.description && task.description.trim().length > 0;
      const doneClass = col.isDone || task.isCompleted ? 'is-done-task' : '';

      return `
        <div class="kanban-card ${doneClass}" draggable="${canWrite}" data-id="${task.id}" style="${cardStyle}">
          ${task.coverUrl
            ? `<img class="kanban-card-cover kanban-card-cover-image" loading="lazy" decoding="async" src="${escapeAttribute(task.coverUrl)}" alt="Portada de la tarjeta">`
            : task.coverColor ? `<div class="kanban-card-cover" style="background:${task.coverColor};" aria-label="Portada de color"></div>` : ''}
          <div class="card-title">${escapeHtml(task.name)}</div>
          ${renderTaskLabels(task, 3)}
          ${task.fecha ? `<div class="card-date"><i class="far fa-calendar"></i> ${formatDate(task.fecha)}</div>` : ''}
          ${task.isCompleted ? '<div class="card-completed"><i class="fas fa-check-circle"></i> Completada</div>' : ''}
          ${renderChecklistProgressBadge(task)}
          <div class="card-tags">
            ${task.materia ? `<span class="card-tag" style="color:${materiaColor};border-left-color:${materiaColor};">${escapeHtml(task.materia)}</span>` : ''}
            <span class="card-tag" style="color:${priorityColor};border-left-color:${priorityColor};">${escapeHtml(priorityIcon)} ${escapeHtml(task.priority)}</span>
          </div>
          <div class="card-footer">
            ${renderTaskMemberAvatars(task, 3)}
            <span class="card-actions">
              ${renderCommentCountBadge(task)}
              ${task.addressText ? `<i class="fas fa-map-marker-alt task-location-indicator" title="${escapeAttribute(task.addressText)}" aria-label="Tiene ubicación"></i>` : ''}
              <i class="far fa-file-alt notes-btn ${hasDescription ? 'has-notes' : ''}" data-action="notes" data-id="${task.id}" title="${hasDescription ? 'Ver o editar descripción' : 'Agregar descripción'}"></i>
              <button class="card-attachment-btn" type="button" data-id="${task.id}" title="${task.attachmentCount ? `Ver ${task.attachmentCount} adjunto(s)` : 'Ver adjuntos'}" aria-label="Ver adjuntos de ${escapeAttribute(task.name)}"><i class="fas fa-paperclip" aria-hidden="true"></i>${task.attachmentCount ? `<span class="card-attachment-count" aria-hidden="true">${task.attachmentCount}</span>` : ''}</button>
            </span>
          </div>
        </div>`;
    }).join('');

    return `
      <div class="kanban-column" data-estado="${escapeAttribute(col.label)}" data-id="${col.id}" draggable="true">
        <div class="kanban-column-header" style="background:${safeColor(col.color, '#555878')};">
          <div class="column-title">
            <span>${escapeHtml(col.label)} ${col.isDone ? '<i class="fas fa-check-circle" style="font-size:10px;margin-left:4px;opacity:0.8;" title="Columna de Finalización"></i>' : ''}</span>
            <span class="column-count">${columnTasks.length}</span>
          </div>
          ${canWrite ? `<div class="column-actions">
            <button class="column-edit" data-id="${col.id}" title="Editar columna"><i class="fas fa-pen"></i></button>
            <button class="column-delete" data-id="${col.id}" title="Eliminar columna"><i class="fas fa-trash-alt"></i></button>
          </div>` : ''}
        </div>
        <div class="kanban-cards" data-estado="${escapeAttribute(col.label)}">
          ${cardsHtml}
        </div>
        ${canWrite ? `<div class="kanban-add-item" data-estado="${escapeAttribute(col.label)}">
          <i class="fas fa-plus"></i> Agregar elemento
        </div>` : ''}
      </div>`;
  }).join('');

  if (canWrite) setupDragAndDrop();
}

function applySort() {
  if (!state.sortBy) return;
  const { field, order } = state.sortBy;
  const multiplier = order === 'desc' ? -1 : 1;
  
  state.tasks.sort((a, b) => {
    let valA = a[field] || '';
    let valB = b[field] || '';
    
    if (field === 'priority') {
      valA = state.priorities?.find(priority => priority.name === valA)?.level || 0;
      valB = state.priorities?.find(priority => priority.name === valB)?.level || 0;
    } else if (field === 'fecha') {
      valA = valA ? new Date(valA).getTime() : 0;
      valB = valB ? new Date(valB).getTime() : 0;
    } else if (typeof valA === 'string' && typeof valB === 'string') {
      valA = valA.toLowerCase();
      valB = valB.toLowerCase();
    }
    
    if (valA < valB) return -1 * multiplier;
    if (valA > valB) return 1 * multiplier;
    return 0;
  });
}

function populateCatalogSelects() {
  const selectOptions = [
    {
      ids: ['task-materia', 'edit-materia'],
      placeholder: `— Seleccionar ${state.subjectLabel} —`,
      values: state.subjects || []
    },
    {
      ids: ['task-priority', 'edit-priority'],
      placeholder: '— Seleccionar prioridad —',
      values: state.priorities || []
    }
  ];

  selectOptions.forEach(({ ids, placeholder, values }) => {
    ids.forEach(id => {
      const select = document.getElementById(id);
      if (!select) return;

      const placeholderOption = new Option(placeholder, '');
      const options = values.map(value => new Option(value.name, value.name));
      select.replaceChildren(placeholderOption, ...options);
    });
  });
}

// ---- FILTERING ----
function getFilteredTasks() {
  document.getElementById('clear-board-filters').classList.toggle('hidden', !boardFilters.has(state.currentBoardId));
  const q = state.searchQuery.toLowerCase();
  const currentMember = state.members.find((member) => member.is_current_user);
  const filteredMemberId = state.memberFilter === 'me'
    ? currentMember?.user_id
    : Number(state.memberFilter) || null;
  return state.tasks.filter((task) => {
    const matchesSearch = !q
      || task.name.toLowerCase().includes(q)
      || (task.materia && task.materia.toLowerCase().includes(q))
      || task.estado.toLowerCase().includes(q)
      || task.priority.toLowerCase().includes(q)
      || task.designado.toLowerCase().includes(q)
      || task.addressText.toLowerCase().includes(q)
      || task.locationName.toLowerCase().includes(q);
    const matchesMember = !state.memberFilter
      || (filteredMemberId && task.members.some((member) => member.user_id === filteredMemberId));
    return matchesSearch && matchesMember && matchesBoardFilter(task);
  });
}

let boardMap = null;
let boardMapMarkers = null;
let boardMapBoardId = null;

function createMapLocationRow(task) {
  const hasCoordinates = task.latitude !== null && task.longitude !== null;
  return `
    <button type="button" class="map-location-row" data-task-id="${task.id}">
      <i class="fas ${hasCoordinates ? 'fa-map-marker-alt' : 'fa-location-dot'}" aria-hidden="true"></i>
      <span>
        <strong>${escapeHtml(task.name)}</strong>
        <small>${escapeHtml(task.locationName || task.addressText)}</small>
      </span>
      ${hasCoordinates ? '' : '<em>Sin coordenadas</em>'}
    </button>`;
}

function createMapPopup(tasks) {
  const container = document.createElement('div');
  container.className = 'map-popup';
  const heading = document.createElement('strong');
  heading.textContent = tasks.length === 1
    ? (tasks[0].locationName || tasks[0].addressText)
    : `${tasks.length} tarjetas en esta zona`;
  container.appendChild(heading);
  tasks.forEach((task) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = task.name;
    button.addEventListener('click', () => openTaskDetailModal(task.id));
    container.appendChild(button);
  });
  return container;
}

function groupMapTasks(tasks) {
  const groups = new Map();
  tasks.forEach((task) => {
    const key = `${task.latitude.toFixed(4)}:${task.longitude.toFixed(4)}`;
    const group = groups.get(key) || [];
    group.push(task);
    groups.set(key, group);
  });
  return [...groups.values()];
}

function renderMapView() {
  const list = document.getElementById('map-location-list');
  const summary = document.getElementById('map-view-summary');
  const filter = document.getElementById('map-location-filter');
  if (!list || !summary || !filter) return;

  const addressedTasks = getFilteredTasks().filter((task) => task.addressText);
  const mappedTasks = addressedTasks.filter((task) => (
    Number.isFinite(task.latitude) && Number.isFinite(task.longitude)
  ));
  const visibleTasks = filter.value === 'coordinates' ? mappedTasks : addressedTasks;
  summary.textContent = `${addressedTasks.length} con dirección · ${mappedTasks.length} con coordenadas`;
  list.innerHTML = visibleTasks.length
    ? visibleTasks.map(createMapLocationRow).join('')
    : '<p class="map-empty-state">No hay ubicaciones que coincidan con los filtros actuales.</p>';

  if (!window.L) {
    document.getElementById('board-map').innerHTML = `
      <div class="map-error-state">
        <i class="fas fa-map-marked-alt"></i>
        <strong>El mapa no está disponible</strong>
        <span>Puedes abrir cada dirección desde la lista sin bloquear el tablero.</span>
      </div>`;
    return;
  }

  if (!boardMap || boardMapBoardId !== state.currentBoardId) {
    if (boardMap) boardMap.remove();
    document.getElementById('board-map').replaceChildren();
    boardMap = window.L.map('board-map', { preferCanvas: true });
    boardMapBoardId = state.currentBoardId;
    window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(boardMap);
    boardMapMarkers = window.L.layerGroup().addTo(boardMap);
  }

  boardMapMarkers.clearLayers();
  const bounds = [];
  groupMapTasks(mappedTasks).forEach((tasks) => {
    const latitude = tasks.reduce((total, task) => total + task.latitude, 0) / tasks.length;
    const longitude = tasks.reduce((total, task) => total + task.longitude, 0) / tasks.length;
    const marker = window.L.marker([latitude, longitude], {
      title: tasks.length === 1 ? tasks[0].name : `${tasks.length} tarjetas`
    });
    marker.bindPopup(createMapPopup(tasks));
    marker.addTo(boardMapMarkers);
    bounds.push([latitude, longitude]);
  });

  if (bounds.length === 1) boardMap.setView(bounds[0], 15);
  else if (bounds.length > 1) boardMap.fitBounds(bounds, { padding: [30, 30], maxZoom: 15 });
  else boardMap.setView([0, 0], 2);
  setTimeout(() => boardMap?.invalidateSize(), 0);
}

// ---- VIEW SWITCHING ----
function switchView(view, { persist = true } = {}) {
  if (!['table', 'kanban', 'map'].includes(view)) view = 'table';
  state.currentView = view;
  document.getElementById('table-view').classList.toggle('hidden', view !== 'table');
  document.getElementById('kanban-view').classList.toggle('hidden', view !== 'kanban');
  document.getElementById('map-view').classList.toggle('hidden', view !== 'map');

  document.querySelectorAll('.tab[data-view]').forEach(tab => {
    tab.classList.toggle('active', tab.dataset.view === view);
  });

  if (view === 'table') renderTable();
  else if (view === 'kanban') renderKanban();
  else renderMapView();
  saveState();
  if (persist) {
    persistCurrentView().catch((error) => {
      console.error('Error saving the current board view:', error);
      showToast('No se pudo guardar la vista seleccionada', 'error');
    });
  }
}

// ---- CELL EDITING DROPDOWN ----
function showCellDropdown(td, taskId, field) {
  closeCellDropdown();

  let options;
  if (field === 'materia') {
    options = (state.subjects || []).map(s => ({ key: s.name, label: s.name, color: s.color }));
    options.unshift({ key: '', label: '— Ninguna —', color: '#555878' });
  } else if (field === 'estado') {
    options = state.columns.map(col => ({ key: col.label, label: col.label, color: col.color }));
  } else if (field === 'priority') {
    options = (state.priorities || []).map(p => ({ key: p.name, label: (p.icon || '') + ' ' + p.name, color: p.color }));
  } else return;

  const dropdown = document.getElementById('cell-dropdown');
  dropdown.innerHTML = options.map(opt =>
    `<div class="cell-dropdown-item" data-value="${escapeAttribute(opt.key)}">
      <span class="dropdown-color" style="background:${safeColor(opt.color, '#555878')};"></span>
      <span>${escapeHtml(opt.label)}</span>
    </div>`
  ).join('');

  // Position dropdown near the cell
  const rect = td.getBoundingClientRect();
  dropdown.style.top = rect.bottom + 4 + 'px';
  dropdown.style.left = Math.min(rect.left, window.innerWidth - 190) + 'px';
  dropdown.classList.remove('hidden');

  // Handle clicks
  dropdown.querySelectorAll('.cell-dropdown-item').forEach(item => {
    item.addEventListener('click', () => {
      const value = item.dataset.value;
      updateTask(taskId, field, value);
      closeCellDropdown();
    });
  });
}

function closeCellDropdown() {
  const dropdown = document.getElementById('cell-dropdown');
  dropdown.classList.add('hidden');
  dropdown.innerHTML = '';
}

async function updateTask(taskId, field, value) {
  try {
    const task = state.tasks.find(t => t.id === taskId);
    if (!task) return;

    // Reconstruct full payload based on current task to prevent data loss
    let payload = { 
      name: task.name, 
      description: task.description || '',
      start_at: task.startAt,
      due_at: task.dueAt,
      timezone: task.timezone || getUserTimezone(),
      reminder_minutes_before: task.reminderMinutesBefore ?? null,
      is_completed: task.isCompleted,
      member_ids: task.members.map((member) => member.user_id),
      label_ids: task.labels.map((label) => label.id)
    };

    payload.column_id = state.columns.find(c => c.label === task.estado)?.id || state.columns[0].id;
    
    const currentSubj = state.subjects?.find(s => s.name === task.materia);
    if (currentSubj) payload.subject_id = currentSubj.id;
    
    const currentPrio = state.priorities?.find(p => p.name === task.priority);
    if (currentPrio) payload.priority_id = currentPrio.id;

    if (field === 'estado') {
      payload.column_id = state.columns.find(c => c.label === value)?.id || payload.column_id;
    } else if (field === 'materia') {
      const subj = state.subjects?.find(s => s.name === value);
      payload.subject_id = subj ? subj.id : null;
    } else if (field === 'priority') {
      const prio = state.priorities?.find(p => p.name === value);
      payload.priority_id = prio ? prio.id : null;
    } else if (field === 'name') {
      payload.name = value;
    } else if (field === 'fecha') {
      payload.due_at = value ? toUtcDateTime(value) : null;
    } else if (field === 'description' || field === 'notes') {
      payload.description = value;
    }

    await window.api.updateTask(state.currentBoardId, taskId, payload);
    await loadState();

    if (state.currentView === 'table') renderTable();
    else renderKanban();
    showToast('Tarea actualizada', 'success');
  } catch (err) {
    console.error(err);
    showToast('Error al actualizar tarea', 'error');
  }
}

async function deleteTask(taskId) {
  try {
    const confirmed = await showConfirmModal('¿Archivar esta tarjeta? Podrás restaurarla desde la papelera.');
    if (!confirmed) return;
    await window.api.deleteTask(state.currentBoardId, taskId);
    await loadState();
    if (state.currentView === 'table') renderTable();
    else renderKanban();
    showToast('Tarjeta archivada', 'info');
  } catch (err) {
    console.error(err);
    showToast('Error al archivar la tarjeta', 'error');
  }
}

let archivedBoardsOffset = 0;
let archivedBoardsRequest = 0;
let archivedBoardsFocus;

function openArchivedBoardsModal() {
  archivedBoardsOffset = 0;
  archivedBoardsFocus = document.activeElement;
  document.getElementById('modal-archived-boards').classList.remove('hidden');
  document.getElementById('archived-boards-close').focus();
  refreshArchivedBoards();
}

function closeArchivedBoardsModal() {
  archivedBoardsRequest++;
  document.getElementById('modal-archived-boards').classList.add('hidden');
  if (archivedBoardsFocus?.isConnected) archivedBoardsFocus.focus();
}

async function refreshArchivedBoards() {
  const request = ++archivedBoardsRequest;
  const list = document.getElementById('archived-boards-list');
  const status = document.getElementById('archived-boards-status');
  status.textContent = 'Cargando tableros archivados…';
  ['archived-boards-prev', 'archived-boards-next'].forEach((id) => { document.getElementById(id).disabled = true; });
  try {
    const result = await window.api.getBoards(25, archivedBoardsOffset, 'archived');
    if (request !== archivedBoardsRequest) return;
    if (!result.items.length && archivedBoardsOffset > 0) { archivedBoardsOffset = Math.max(0, archivedBoardsOffset - 25); return refreshArchivedBoards(); }
    list.replaceChildren();
    if (!result.items.length) list.innerHTML = '<p class="empty-state">No tienes tableros archivados.</p>';
    result.items.forEach((board) => {
      const row = document.createElement('div'); row.className = 'trash-row';
      const title = document.createElement('strong'); title.textContent = board.name;
      const actions = document.createElement('div'); actions.className = 'trash-actions';
      const addAction = (action, label, icon, allowed, handler) => {
        const button = document.createElement('button'); button.className = 'btn btn-ghost btn-sm';
        button.dataset.archivedBoardAction = action; button.dataset.boardId = board.id;
        button.innerHTML = `<i class="fas ${icon}" aria-hidden="true"></i> ${label}`;
        button.disabled = !allowed;
        button.dataset.allowed = String(allowed);
        button.addEventListener('click', async () => {
          actions.querySelectorAll('button').forEach((control) => { control.disabled = true; });
          let completed = false;
          try { await handler(); completed = true; }
          catch (error) { status.textContent = error.message || 'No se pudo completar la acción. Usa Actualizar para reintentar.'; }
          finally {
            if (completed && action === 'restore' && !document.getElementById('modal-archived-boards').classList.contains('hidden')) {
              await refreshArchivedBoards();
            } else if (row.isConnected) {
              actions.querySelectorAll('button').forEach((control) => { control.disabled = control.dataset.allowed !== 'true'; });
            }
          }
        });
        actions.append(button);
      };
      addAction('view', 'Ver', 'fa-eye', true, async () => {
        if (!state.boards.some((item) => item.id === board.id)) state.boards.push(board);
        state.currentBoardId = board.id; localStorage.setItem(CURRENT_BOARD_KEY, String(board.id));
        await loadState(); populateCatalogSelects(); applyBackground(); renderBoardSelector();
        switchView(state.currentView, { persist: false }); closeArchivedBoardsModal();
      });
      addAction('restore', 'Restaurar', 'fa-undo', ['owner', 'admin'].includes(board.role), async () => {
        await window.api.restoreBoard(board.id); await loadBoards(); await loadState();
        populateCatalogSelects(); applyBackground(); switchView(state.currentView, { persist: false });
        showToast('Tablero restaurado', 'success');
      });
      addAction('delete', 'Eliminar', 'fa-trash-alt', board.role === 'owner', async () => { openBoardDeletionModal(board); });
      row.append(title, actions); list.append(row);
    });
    document.getElementById('archived-boards-prev').disabled = archivedBoardsOffset === 0;
    document.getElementById('archived-boards-next').disabled = !result.pagination?.has_more;
    document.getElementById('archived-boards-page').textContent = `Página ${Math.floor(archivedBoardsOffset / 25) + 1}`;
    status.textContent = '';
  } catch (error) {
    if (request === archivedBoardsRequest) status.textContent = error.message || 'No se pudieron cargar los tableros. Usa Actualizar para reintentar.';
  }
}

let trashSession = null;

async function openTrashModal() {
  if (!state.currentBoardId) { showToast('Selecciona un tablero para consultar sus tarjetas archivadas.', 'info'); return; }
  trashSession = { boardId: state.currentBoardId, offset: 0, request: 0, focus: document.activeElement };
  document.getElementById('modal-trash').classList.remove('hidden');
  document.getElementById('modal-trash-close').focus();
  await refreshTrash();
}

async function refreshTrash() {
  const session = trashSession;
  if (!session) return;
  const request = ++session.request;
  const list = document.getElementById('trash-list');
  const status = document.getElementById('trash-status');
  status.textContent = 'Cargando tarjetas archivadas…';
  ['trash-prev', 'trash-next'].forEach((id) => { document.getElementById(id).disabled = true; });
  try {
    const board = state.boards.find((item) => item.id === session.boardId);
    const canEdit = board && !board.is_archived && ['owner', 'admin', 'member'].includes(board.role);
    document.getElementById('trash-context').textContent = `Tablero: ${board?.name || ''}. ${board?.is_archived ? 'Restaura primero el tablero para recuperar o eliminar sus tarjetas.' : canEdit ? 'Restaurar conserva la tarjeta. Eliminar definitivamente también elimina sus adjuntos.' : 'Tu rol permite consultar, pero no restaurar ni eliminar tarjetas.'}`;
    const result = await window.api.getArchivedTasks(session.boardId, 25, session.offset);
    if (trashSession !== session || request !== session.request) return;
    if (!result.items.length && session.offset > 0) { session.offset = Math.max(0, session.offset - 25); return refreshTrash(); }
    document.getElementById('trash-prev').disabled = session.offset === 0;
    document.getElementById('trash-next').disabled = !result.pagination?.has_more;
    document.getElementById('trash-page').textContent = `Página ${Math.floor(session.offset / 25) + 1}`;
    status.textContent = '';
    if (result.items.length === 0) {
      list.innerHTML = '<p class="empty-state">No hay tarjetas archivadas en este tablero.</p>';
      return;
    }
    const rows = result.items.map((task) => {
      const row = document.createElement('div');
      row.className = 'trash-row';
      const details = document.createElement('div');
      const name = document.createElement('strong');
      name.textContent = task.name;
      const date = document.createElement('small');
      date.textContent = `Archivada: ${new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(task.deleted_at))}`;
      details.append(name, date);
      const actions = document.createElement('div');
      actions.className = 'trash-actions';
      const restoreButton = document.createElement('button');
      restoreButton.className = 'btn btn-accent btn-sm';
      restoreButton.innerHTML = '<i class="fas fa-undo"></i> Restaurar';
      restoreButton.disabled = !canEdit;
      restoreButton.dataset.archivedTaskRestore = task.id;
      restoreButton.addEventListener('click', async () => {
        restoreButton.disabled = true; deleteButton.disabled = true;
        try {
          await window.api.restoreTask(session.boardId, task.id);
          await loadState(); refreshCurrentView(); await refreshTrash();
          showToast('Tarjeta restaurada', 'success');
        } catch (error) { status.textContent = error.message || 'No se pudo restaurar la tarjeta.'; }
        finally { restoreButton.disabled = !canEdit; deleteButton.disabled = !canEdit; }
      });
      const deleteButton = document.createElement('button');
      deleteButton.className = 'btn btn-danger btn-sm';
      deleteButton.innerHTML = '<i class="fas fa-trash-alt"></i> Eliminar definitivamente';
      deleteButton.disabled = !canEdit;
      deleteButton.dataset.archivedTaskDelete = task.id;
      deleteButton.addEventListener('click', async () => {
        const confirmed = await showConfirmModal(`¿Eliminar definitivamente la tarjeta "${task.name}" y sus adjuntos? No podrás recuperarla.`);
        if (!confirmed) return;
        restoreButton.disabled = true; deleteButton.disabled = true;
        try {
          await window.api.permanentlyDeleteTask(session.boardId, task.id);
          await refreshTrash(); showToast('Tarjeta eliminada definitivamente', 'info');
        } catch (error) { status.textContent = error.message || 'No se pudo eliminar la tarjeta.'; }
        finally { restoreButton.disabled = !canEdit; deleteButton.disabled = !canEdit; }
      });
      actions.append(restoreButton, deleteButton);
      row.append(details, actions);
      return row;
    });
    list.replaceChildren(...rows);
  } catch (error) {
    console.error(error);
    if (trashSession === session && request === session.request) status.textContent = 'No se pudieron cargar las tarjetas archivadas. Cierra y abre este diálogo para reintentar.';
  }
}

function closeTrashModal() {
  const focus = trashSession?.focus;
  trashSession = null;
  document.getElementById('modal-trash').classList.add('hidden');
  if (focus?.isConnected) focus.focus();
}

async function copyCurrentTaskLink() {
  if (!currentDetailTaskId) return;
  const url = new URL(window.location.href);
  url.hash = `board=${state.currentBoardId}&card=${currentDetailTaskId}`;
  try {
    await navigator.clipboard.writeText(url.toString());
    showToast('Enlace de la tarjeta copiado', 'success');
  } catch (error) {
    showToast('No se pudo copiar el enlace', 'error');
  }
}

let transferColumnsRequest = 0;

function writableDestinationBoards() {
  return state.boards.filter((board) => (
    !board.is_archived && ['owner', 'admin', 'member'].includes(board.role)
  ));
}

function updateTaskTransferForm() {
  const operation = document.getElementById('transfer-operation').value;
  const destinationBoardId = Number(document.getElementById('transfer-board').value);
  const isCrossBoard = destinationBoardId !== state.currentBoardId;
  const nameGroup = document.getElementById('transfer-name-group');
  const nameInput = document.getElementById('transfer-name');
  const saveButton = document.getElementById('modal-transfer-save');
  nameGroup.classList.toggle('hidden', operation !== 'copy');
  nameInput.required = operation === 'copy';
  saveButton.innerHTML = operation === 'copy'
    ? '<i class="far fa-copy"></i> Copiar tarjeta'
    : '<i class="fas fa-arrow-right"></i> Mover tarjeta';

  let message = 'La tarjeta conservará sus datos, responsables, etiquetas y checklists.';
  if (operation === 'copy') {
    message += ' Los comentarios, la actividad y los archivos no se copian.';
  } else if (isCrossBoard) {
    message = 'Se creará la tarjeta en el tablero de destino y el original quedará archivado con su conversación e historial. Solo se conservarán responsables, etiquetas, materia y prioridad que también existan en el destino.';
  } else {
    message = 'La tarjeta conservará su conversación, actividad y enlace dentro de este tablero.';
  }
  document.getElementById('transfer-notice').textContent = message;
}

async function loadTaskTransferColumns(boardId, preferredColumnId = null) {
  const requestId = ++transferColumnsRequest;
  const select = document.getElementById('transfer-column');
  const help = document.getElementById('transfer-column-help');
  const saveButton = document.getElementById('modal-transfer-save');
  select.disabled = true;
  saveButton.disabled = true;
  select.replaceChildren(new Option('Cargando listas…', ''));
  help.textContent = '';

  try {
    const columns = boardId === state.currentBoardId
      ? state.columns.map((column) => ({ id: column.id, name: column.label }))
      : await window.api.getColumns(boardId);
    if (requestId !== transferColumnsRequest) return;
    if (columns.length === 0) {
      select.replaceChildren(new Option('Este tablero no tiene listas', ''));
      help.textContent = 'Crea una lista en el tablero de destino antes de continuar.';
      return;
    }
    select.replaceChildren(...columns.map((column) => new Option(column.name, column.id)));
    if (preferredColumnId && columns.some((column) => column.id === preferredColumnId)) {
      select.value = String(preferredColumnId);
    }
    select.disabled = false;
    saveButton.disabled = false;
  } catch (error) {
    if (requestId !== transferColumnsRequest) return;
    console.error(error);
    select.replaceChildren(new Option('No se pudieron cargar las listas', ''));
    help.textContent = error.message || 'Intenta nuevamente.';
  }
}

async function openTaskTransferModal() {
  const task = state.tasks.find((candidate) => candidate.id === currentDetailTaskId);
  if (!task) return;
  const destinationBoards = writableDestinationBoards();
  if (destinationBoards.length === 0) {
    showToast('No tienes un tablero de destino con permiso de edición', 'error');
    return;
  }

  const operation = document.getElementById('transfer-operation');
  operation.value = 'copy';
  const moveOption = operation.querySelector('option[value="move"]');
  moveOption.disabled = !canWriteCurrentBoard();
  const name = `${task.name.slice(0, 247)} (copia)`;
  document.getElementById('transfer-name').value = name;
  const boardSelect = document.getElementById('transfer-board');
  boardSelect.replaceChildren(...destinationBoards.map((board) => new Option(board.name, board.id)));
  const currentIsWritable = destinationBoards.some((board) => board.id === state.currentBoardId);
  boardSelect.value = String(currentIsWritable ? state.currentBoardId : destinationBoards[0].id);
  document.getElementById('modal-task-transfer').classList.remove('hidden');
  updateTaskTransferForm();
  await loadTaskTransferColumns(Number(boardSelect.value), task.columnId);
}

function closeTaskTransferModal() {
  transferColumnsRequest += 1;
  document.getElementById('modal-task-transfer').classList.add('hidden');
}

async function submitTaskTransfer(event) {
  event.preventDefault();
  const taskId = currentDetailTaskId;
  const sourceBoardId = state.currentBoardId;
  if (!taskId || !sourceBoardId) return;
  const operation = document.getElementById('transfer-operation').value;
  const destinationBoardId = Number(document.getElementById('transfer-board').value);
  const destinationColumnId = Number(document.getElementById('transfer-column').value);
  if (!destinationBoardId || !destinationColumnId) {
    showToast('Selecciona un tablero y una lista de destino', 'error');
    return;
  }
  if (operation === 'move' && destinationBoardId !== sourceBoardId) {
    const confirmed = await showConfirmModal(
      'Al mover entre tableros, el original quedará archivado con sus comentarios y actividad. ¿Deseas continuar?'
    );
    if (!confirmed) return;
  }

  const saveButton = document.getElementById('modal-transfer-save');
  saveButton.disabled = true;
  try {
    const payload = {
      destination_board_id: destinationBoardId,
      destination_column_id: destinationColumnId,
      ...(operation === 'copy' ? { name: document.getElementById('transfer-name').value.trim() } : {})
    };
    const result = operation === 'copy'
      ? await window.api.copyTask(sourceBoardId, taskId, payload)
      : await window.api.moveTask(sourceBoardId, taskId, payload);

    closeTaskTransferModal();
    closeTaskDetailModal();
    state.currentBoardId = result.destination_board_id;
    localStorage.setItem(CURRENT_BOARD_KEY, String(state.currentBoardId));
    await loadState();
    populateCatalogSelects();
    applyBackground();
    switchView(state.currentView, { persist: false });
    renderBoardSelector();
    openTaskDetailModal(result.task.id);
    showToast(operation === 'copy' ? 'Tarjeta copiada' : 'Tarjeta movida', 'success');
  } catch (error) {
    console.error(error);
    showToast(error.message || 'No se pudo completar la acción', 'error');
  } finally {
    saveButton.disabled = false;
  }
}

function getTaskLinkContext() {
  const parameters = new URLSearchParams(window.location.hash.slice(1));
  const boardId = Number(parameters.get('board'));
  const cardId = Number(parameters.get('card'));
  return {
    boardId: Number.isInteger(boardId) && boardId > 0 ? boardId : null,
    cardId: Number.isInteger(cardId) && cardId > 0 ? cardId : null
  };
}

// ---- NEW TASK MODAL ----
const coverDrafts = { task: null, edit: null };
let taskFormSaving = false;
let editFormSaving = false;

function resetCoverDraft(prefix, task = null) {
  const previous = coverDrafts[prefix];
  if (previous?.previewUrl) URL.revokeObjectURL(previous.previewUrl);
  const draft = { boardId: state.currentBoardId, taskId: task?.id || null, file: null, attachmentId: task?.coverAttachmentId || null, initialAttachmentId: task?.coverAttachmentId || null, previewUrl: null, dirty: false, attachments: [], uploadedAttachmentId: null };
  coverDrafts[prefix] = draft;
  document.getElementById(`${prefix}-cover-file`).value = '';
  document.getElementById(`${prefix}-cover-status`).textContent = '';
  document.getElementById(`${prefix}-cover-color`).value = task?.coverAttachmentId ? 'image' : task?.coverColor || '';
  updateCoverControls(prefix, task?.coverUrl);
  if (prefix === 'edit') loadCoverChoices(draft);
}

function updateCoverControls(prefix, previewUrl = null) {
  const type = document.getElementById(`${prefix}-cover-color`).value;
  document.getElementById(`${prefix}-cover-image-controls`).classList.toggle('hidden', type !== 'image');
  const preview = document.getElementById(`${prefix}-cover-preview`);
  if (previewUrl) preview.src = previewUrl;
  else preview.removeAttribute('src');
  preview.classList.toggle('hidden', !previewUrl || type !== 'image');
}

async function loadCoverChoices(draft) {
  const select = document.getElementById('edit-cover-attachment');
  replaceSelectOptions(select, 'Cargando imágenes…', []);
  try {
    const attachments = await window.api.getAttachments(draft.boardId, draft.taskId);
    if (coverDrafts.edit !== draft) return;
    draft.attachments = attachments.filter((attachment) => attachment.kind === 'file' && attachment.status === 'ready' && attachment.mime_type?.startsWith('image/'));
    replaceSelectOptions(select, 'Seleccionar imagen…', draft.attachments.map((attachment) => ({ value: attachment.id, label: attachment.display_name })));
    select.value = draft.attachmentId || '';
  } catch (error) {
    if (coverDrafts.edit !== draft) return;
    replaceSelectOptions(select, 'No se pudieron cargar las imágenes', []);
    document.getElementById('edit-cover-status').textContent = 'Puedes mantener la portada actual o subir una nueva imagen.';
  }
}

function validCoverSelection(prefix) {
  const draft = coverDrafts[prefix];
  if (document.getElementById(`${prefix}-cover-color`).value !== 'image') return true;
  if (draft?.file || draft?.attachmentId || draft?.uploadedAttachmentId) return true;
  document.getElementById(`${prefix}-cover-status`).textContent = 'Selecciona una imagen para usarla como portada.';
  document.getElementById(`${prefix}-cover-file`).focus();
  return false;
}

async function saveCoverDraft(prefix, taskId) {
  const draft = coverDrafts[prefix];
  const type = document.getElementById(`${prefix}-cover-color`).value;
  if (!draft) return;
  if (type !== 'image') {
    if (draft.dirty && draft.initialAttachmentId && type === '') await window.api.setAttachmentCover(draft.boardId, taskId, null);
    return;
  }
  if (!draft.dirty && prefix === 'edit') return;
  const status = document.getElementById(`${prefix}-cover-status`);
  if (draft.file && !draft.uploadedAttachmentId) {
    status.textContent = 'Subiendo portada…';
    const attachment = await window.api.uploadAttachment(draft.boardId, taskId, draft.file, { onProgress: (progress) => { status.textContent = `Subiendo portada… ${progress}%`; } });
    draft.uploadedAttachmentId = attachment.id;
  }
  const attachmentId = draft.uploadedAttachmentId || draft.attachmentId;
  await window.api.setAttachmentCover(draft.boardId, taskId, attachmentId);
  status.textContent = 'Portada guardada.';
}

function setupCoverEditors() {
  ['task', 'edit'].forEach((prefix) => {
    document.getElementById(`${prefix}-cover-color`).addEventListener('change', () => {
      const draft = coverDrafts[prefix];
      if (!draft) return;
      draft.dirty = true;
      const url = draft.previewUrl || (prefix === 'edit' ? state.tasks.find((task) => task.id === draft.taskId)?.coverUrl : null);
      updateCoverControls(prefix, url);
    });
    document.getElementById(`${prefix}-cover-file`).addEventListener('change', (event) => {
      const draft = coverDrafts[prefix];
      const file = event.target.files[0];
      if (!draft || !file) return;
      const extension = file.name.split('.').at(-1).toLowerCase();
      const types = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp' };
      if (!file.size || file.size > 10 * 1024 * 1024 || types[extension] !== file.type) {
        document.getElementById(`${prefix}-cover-status`).textContent = 'Selecciona una imagen JPG, PNG, GIF o WebP de hasta 10 MB.';
        event.target.value = '';
        return;
      }
      if (draft.previewUrl) URL.revokeObjectURL(draft.previewUrl);
      draft.file = file;
      draft.dirty = true;
      draft.uploadedAttachmentId = null;
      draft.previewUrl = URL.createObjectURL(file);
      document.getElementById(`${prefix}-cover-status`).textContent = 'La imagen se guardará al guardar la tarjeta.';
      updateCoverControls(prefix, draft.previewUrl);
    });
  });
  document.getElementById('edit-cover-attachment').addEventListener('change', async (event) => {
    const draft = coverDrafts.edit;
    if (!draft) return;
    draft.attachmentId = Number(event.target.value) || null;
    draft.file = null;
    draft.uploadedAttachmentId = null;
    draft.dirty = true;
    document.getElementById('edit-cover-file').value = '';
    if (draft.previewUrl) URL.revokeObjectURL(draft.previewUrl);
    draft.previewUrl = null;
    updateCoverControls('edit');
    if (!draft.attachmentId) return;
    const selectedId = draft.attachmentId;
    try {
      const access = await window.api.getAttachmentAccess(draft.boardId, draft.taskId, selectedId, true);
      if (coverDrafts.edit === draft && draft.attachmentId === selectedId && !draft.file) updateCoverControls('edit', access.url);
    } catch { document.getElementById('edit-cover-status').textContent = 'No se pudo cargar la previsualización. Puedes guardar la selección.'; }
  });
}

function openNewTaskModal(presetEstado) {
  const modal = document.getElementById('modal-new-task');
  modal.classList.remove('hidden');
  // Populate dynamic select for estados
  const estadoSelect = document.getElementById('task-estado');
  replaceSelectOptions(
    estadoSelect,
    '— Seleccionar estado —',
    state.columns.map(column => ({ value: column.label, label: column.label }))
  );

  // Reset form
  document.getElementById('task-name').value = '';
  document.getElementById('task-materia').value = '';
  document.getElementById('task-estado').value = presetEstado || '';
  document.getElementById('task-priority').value = '';
  document.getElementById('task-description').value = '';
  document.getElementById('task-cover-color').value = '';
  resetCoverDraft('task');
  document.getElementById('task-start-at').value = '';
  document.getElementById('task-due-at').value = '';
  document.getElementById('task-reminder').value = '';
  document.querySelectorAll('.task-timezone-help').forEach((element) => {
    element.textContent = `Zona horaria: ${getUserTimezone()}`;
  });
  renderTaskMemberPicker('task-members');
  renderTaskLabelPicker('task-labels');
  clearFormErrors();
  // Focus on name
  setTimeout(() => document.getElementById('task-name').focus(), 100);
}

function closeNewTaskModal() {
  if (taskFormSaving) return;
  if (coverDrafts.task?.previewUrl) URL.revokeObjectURL(coverDrafts.task.previewUrl);
  coverDrafts.task = null;
  document.getElementById('modal-new-task').classList.add('hidden');
}

function clearFormErrors() {
  document.querySelectorAll('.form-error').forEach(el => el.classList.remove('visible'));
  document.querySelectorAll('.form-input, .form-select').forEach(el => el.classList.remove('error'));
}

async function validateAndCreateTask() {
  if (taskFormSaving) return;
  clearFormErrors();
  let isValid = true;

  const name = document.getElementById('task-name').value.trim();
  const materia = document.getElementById('task-materia').value;
  const estado = document.getElementById('task-estado').value;
  const priority = document.getElementById('task-priority').value;
  const description = document.getElementById('task-description').value;
  const coverColor = document.getElementById('task-cover-color').value;
  const startAt = document.getElementById('task-start-at').value;
  const dueAt = document.getElementById('task-due-at').value;
  const reminderValue = document.getElementById('task-reminder').value;
  const memberIds = getSelectedTaskMemberIds('task-members');
  const labelIds = getSelectedTaskLabelIds('task-labels');

  if (!name) {
    document.getElementById('task-name').classList.add('error');
    document.getElementById('error-name').classList.add('visible');
    isValid = false;
  }
  if (!estado) {
    document.getElementById('task-estado').classList.add('error');
    document.getElementById('error-estado').classList.add('visible');
    isValid = false;
  }
  if (startAt && dueAt && new Date(startAt) > new Date(dueAt)) {
    showToast('El vencimiento debe ser posterior al inicio', 'error');
    isValid = false;
  }
  if (reminderValue !== '' && !dueAt) {
    showToast('Selecciona un vencimiento para usar un recordatorio', 'error');
    isValid = false;
  }

  if (!isValid || !validCoverSelection('task')) return;

  taskFormSaving = true;
  const saveButton = document.getElementById('modal-task-save');
  saveButton.disabled = true;
  let createdTaskId = null;
  let coverSaved = false;
  const coverDraft = coverDrafts.task;

  try {
    const col = state.columns.find(c => c.label === estado);
    const subj = state.subjects?.find(s => s.name === materia);
    const prio = state.priorities?.find(p => p.name === priority);

    const payload = {
      name,
      column_id: col ? col.id : state.columns[0].id,
      description,
      cover_color: coverColor === 'image' ? null : coverColor || null,
      start_at: toUtcDateTime(startAt),
      due_at: toUtcDateTime(dueAt),
      timezone: getUserTimezone(),
      reminder_minutes_before: reminderValue === '' ? null : Number(reminderValue),
      is_completed: false,
      member_ids: memberIds,
      label_ids: labelIds
    };
    if (subj) payload.subject_id = subj.id;
    if (prio) payload.priority_id = prio.id;
    const newTask = await window.api.createTask(coverDraft.boardId, payload);
    createdTaskId = newTask.id;
    await saveCoverDraft('task', createdTaskId);
    coverSaved = true;

    // Refresh fully from server or manually insert
    await loadState();

    taskFormSaving = false;
    closeNewTaskModal();
    if (state.currentView === 'table') renderTable();
    else renderKanban();

    showToast('✨ Tarea creada exitosamente', 'success');
  } catch (error) {
    console.error(error);
    if (createdTaskId) {
      taskFormSaving = false;
      closeNewTaskModal();
      try {
        await loadState();
        refreshCurrentView();
        if (!coverSaved) {
          openEditTaskModal(createdTaskId);
          // Keep the selected image or confirmed attachment for a retry on the saved card.
          const editDraft = coverDrafts.edit;
          editDraft.file = coverDraft.file;
          editDraft.uploadedAttachmentId = coverDraft.uploadedAttachmentId;
          editDraft.dirty = true;
          document.getElementById('edit-cover-color').value = coverColor;
          if (editDraft.file) editDraft.previewUrl = URL.createObjectURL(editDraft.file);
          updateCoverControls('edit', editDraft.previewUrl);
          document.getElementById('edit-cover-status').textContent = `No se pudo completar la portada: ${error.message}. Pulsa Guardar para reintentar con la imagen seleccionada.`;
        }
      } catch { /* The saved card can be reloaded later. */ }
      showToast(coverSaved
        ? 'La tarjeta y su portada se guardaron, pero no se pudo actualizar la vista. Recarga el tablero; no necesitas crear otra tarjeta.'
        : 'La tarjeta se creó, pero la portada no se pudo completar. Conservamos la imagen en Editar para reintentar con Guardar.', 'warning');
    } else showToast(error.message || 'Error al crear tarea', 'error');
  } finally {
    taskFormSaving = false;
    saveButton.disabled = false;
  }
}

// ---- LABEL CREATION ----
let labelManagerBoardId = null;
let labelManagerDeletionId = null;
let labelManagerFocus;

function renderLabelManager() {
  document.getElementById('label-manager-list').innerHTML = state.labels.map((label) => `<div class="subject-option-row"><span style="border-left:4px solid ${safeColor(label.color, '#555878')};padding-left:8px">${escapeHtml(label.name)} <small>(${Number(label.card_count || 0)} tarjetas)</small></span><button class="btn btn-ghost btn-sm" data-label-edit="${label.id}">Editar</button><button class="btn btn-ghost btn-sm" data-label-delete="${label.id}">Eliminar</button></div>`).join('') || '<p>No hay etiquetas. Crea la primera.</p>';
}

async function openLabelManager() {
  if (!canWriteCurrentBoard()) return;
  labelManagerBoardId = state.currentBoardId;
  labelManagerFocus = document.activeElement;
  document.getElementById('label-manager-form').reset();
  document.getElementById('label-manager-id').value = '';
  document.getElementById('label-manager-delete-panel').classList.add('hidden');
  document.getElementById('label-manager-status').textContent = 'Cargando etiquetas…';
  document.getElementById('modal-label-manager').classList.remove('hidden');
  document.getElementById('label-manager-name').focus();
  try {
    const labels = await window.api.getLabels(labelManagerBoardId);
    if (labelManagerBoardId !== state.currentBoardId) return;
    state.labels = labels;
    renderLabelManager();
    document.getElementById('label-manager-status').textContent = '';
  } catch (error) { document.getElementById('label-manager-status').textContent = error.message; }
}

function closeLabelManager() {
  document.getElementById('modal-label-manager').classList.add('hidden');
  labelManagerFocus?.focus();
}

async function mutateManagedLabel(button, operation) {
  button.disabled = true;
  const selections = ['task-labels', 'edit-labels'].map(getSelectedTaskLabelIds);
  document.getElementById('label-manager-status').textContent = 'Guardando…';
  try {
    await operation();
    await loadState();
    renderLabelManager();
    ['task-labels', 'edit-labels'].forEach((id, index) => renderTaskLabelPicker(id, selections[index]));
    refreshCurrentView();
    document.getElementById('label-manager-status').textContent = 'Cambios guardados.';
  } catch (error) { document.getElementById('label-manager-status').textContent = error.message; }
  finally { button.disabled = false; }
}

function setupLabelManager() {
  document.getElementById('btn-manage-labels').addEventListener('click', openLabelManager);
  ['label-manager-close', 'label-manager-done'].forEach((id) => document.getElementById(id).addEventListener('click', closeLabelManager));
  document.getElementById('label-manager-new').addEventListener('click', () => {
    document.getElementById('label-manager-form').reset();
    document.getElementById('label-manager-id').value = '';
    document.getElementById('label-manager-name').focus();
  });
  document.getElementById('label-manager-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const id = Number(document.getElementById('label-manager-id').value);
    const label = { name: document.getElementById('label-manager-name').value.trim(), color: document.getElementById('label-manager-color').value };
    mutateManagedLabel(event.submitter, async () => {
      if (id) await window.api.updateLabel(labelManagerBoardId, id, label);
      else await window.api.createLabel(labelManagerBoardId, label);
      document.getElementById('label-manager-form').reset();
      document.getElementById('label-manager-id').value = '';
    });
  });
  document.getElementById('label-manager-list').addEventListener('click', (event) => {
    const edit = event.target.closest('[data-label-edit]');
    const remove = event.target.closest('[data-label-delete]');
    const label = state.labels.find((candidate) => candidate.id === Number(edit?.dataset.labelEdit || remove?.dataset.labelDelete));
    if (!label) return;
    if (edit) {
      document.getElementById('label-manager-id').value = label.id;
      document.getElementById('label-manager-name').value = label.name;
      document.getElementById('label-manager-color').value = label.color;
      document.getElementById('label-manager-name').focus();
    } else {
      labelManagerDeletionId = label.id;
      document.getElementById('label-manager-delete-summary').textContent = `¿Eliminar «${label.name}» del tablero? Se quitará de ${Number(label.card_count || 0)} tarjeta(s), incluidas las de la papelera. Las tarjetas no se eliminan.`;
      document.getElementById('label-manager-delete-panel').classList.remove('hidden');
      document.getElementById('label-manager-delete-cancel').focus();
    }
  });
  document.getElementById('label-manager-delete-cancel').addEventListener('click', () => document.getElementById('label-manager-delete-panel').classList.add('hidden'));
  document.getElementById('label-manager-delete').addEventListener('click', (event) => mutateManagedLabel(event.currentTarget, async () => {
    await window.api.deleteLabel(labelManagerBoardId, labelManagerDeletionId);
    document.getElementById('label-manager-delete-panel').classList.add('hidden');
  }));
  document.getElementById('modal-label-manager').addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeLabelManager();
    if (event.key !== 'Tab') return;
    const controls = [...event.currentTarget.querySelectorAll('button:not(:disabled), input:not([type="hidden"])')].filter((control) => control.offsetParent !== null);
    if (event.shiftKey && document.activeElement === controls[0]) { event.preventDefault(); controls.at(-1)?.focus(); }
    else if (!event.shiftKey && document.activeElement === controls.at(-1)) { event.preventDefault(); controls[0]?.focus(); }
  });
}

let activeLabelPickerId = null;

function openLabelModal(pickerId) {
  activeLabelPickerId = pickerId;
  document.getElementById('label-name').value = '';
  document.getElementById('label-color').value = '#0073ea';
  document.getElementById('modal-label').classList.remove('hidden');
  setTimeout(() => document.getElementById('label-name').focus(), 100);
}

function closeLabelModal() {
  document.getElementById('modal-label').classList.add('hidden');
  activeLabelPickerId = null;
}

async function createLabelFromModal() {
  const name = document.getElementById('label-name').value.trim();
  const color = document.getElementById('label-color').value;
  if (!name) {
    showToast('Escribe un nombre para la etiqueta', 'error');
    return;
  }
  try {
    const selectedIds = activeLabelPickerId
      ? getSelectedTaskLabelIds(activeLabelPickerId)
      : [];
    const label = await window.api.createLabel(state.currentBoardId, { name, color });
    state.labels.push(label);
    state.labels.sort((left, right) => left.name.localeCompare(right.name, 'es'));
    if (activeLabelPickerId) {
      renderTaskLabelPicker(activeLabelPickerId, [...selectedIds, label.id]);
    }
    closeLabelModal();
    showToast('Etiqueta creada', 'success');
  } catch (error) {
    console.error(error);
    showToast(error.message || 'No se pudo crear la etiqueta', 'error');
  }
}

// ---- TASK DETAIL MODAL ----
let currentDetailTaskId = null;
let currentTimeline = { taskId: null, items: [], pagination: null };
const activeAttachmentUploads = new Map();

function customFieldOptions(definition, selectedValue) {
  return [
    '<option value="">Sin valor</option>',
    ...definition.options.map((option) => `<option value="${escapeAttribute(option.option_value)}" ${option.option_value === selectedValue ? 'selected' : ''}>${escapeHtml(option.label)}</option>`)
  ].join('');
}

function customFieldParticipantOptions(participants, selectedValue) {
  return [
    '<option value="">Sin valor</option>',
    ...participants.map((participant) => `<option value="${participant.id}" ${Number(participant.id) === Number(selectedValue) ? 'selected' : ''}>${escapeHtml(participant.display_name)}</option>`)
  ].join('');
}

function renderCustomFieldControl(definition, participants, currency, disabled) {
  const value = definition.value;
  const disabledAttribute = disabled ? 'disabled' : '';
  if (definition.field_type === 'text') {
    return `<input class="form-input" data-custom-field-control value="${escapeAttribute(value || '')}" maxlength="2000" ${disabledAttribute}>`;
  }
  if (definition.field_type === 'number') {
    return `<input class="form-input" data-custom-field-control type="number" step="any" value="${value ?? ''}" ${definition.min_value === null ? '' : `min="${definition.min_value}"`} ${definition.max_value === null ? '' : `max="${definition.max_value}"`} ${disabledAttribute}>`;
  }
  if (definition.field_type === 'currency') {
    return `<div class="custom-field-currency"><input class="form-input" data-custom-field-control type="number" step="0.01" value="${value?.amount ?? ''}" data-currency="${escapeAttribute(value?.currency || currency)}" ${definition.min_value === null ? '' : `min="${definition.min_value}"`} ${definition.max_value === null ? '' : `max="${definition.max_value}"`} ${disabledAttribute}><span>${escapeHtml(value?.currency || currency)}</span></div>`;
  }
  if (definition.field_type === 'date') {
    return `<input class="form-input" data-custom-field-control type="date" value="${escapeAttribute(value || '')}" ${disabledAttribute}>`;
  }
  if (definition.field_type === 'select') {
    return `<select class="form-select" data-custom-field-control ${disabledAttribute}>${customFieldOptions(definition, value)}</select>`;
  }
  if (definition.field_type === 'member') {
    return `<select class="form-select" data-custom-field-control ${disabledAttribute}>${customFieldParticipantOptions(participants, value)}</select>`;
  }
  const selected = new Set((value || []).map(String));
  const choices = definition.field_type === 'multi_select'
    ? definition.options.map((option) => ({ value: option.option_value, label: option.label }))
    : participants.map((participant) => ({ value: String(participant.id), label: participant.display_name }));
  return `<div class="custom-field-checkboxes" data-custom-field-control>${choices.map((choice) => `<label><input type="checkbox" value="${escapeAttribute(choice.value)}" ${selected.has(String(choice.value)) ? 'checked' : ''} ${disabledAttribute}> ${escapeHtml(choice.label)}</label>`).join('') || '<span class="form-help">No hay opciones disponibles.</span>'}</div>`;
}

function readCustomFieldValue(row) {
  const type = row.dataset.fieldType;
  const control = row.querySelector('[data-custom-field-control]');
  if (['multi_select', 'members'].includes(type)) {
    const values = [...control.querySelectorAll('input:checked')].map((input) => input.value);
    return type === 'members' ? values.map(Number) : values;
  }
  const raw = control.value;
  if (raw === '') return null;
  if (type === 'number') return Number(raw);
  if (type === 'currency') return { amount: Number(raw), currency: control.dataset.currency };
  if (type === 'member') return Number(raw);
  return raw;
}

async function saveCardCustomFields(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const dirtyRows = [...form.querySelectorAll('.custom-field-value-row[data-dirty="true"]')];
  if (dirtyRows.length === 0) return;
  const values = dirtyRows.map((row) => ({
    field_id: Number(row.dataset.fieldId),
    value: readCustomFieldValue(row)
  }));
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    await window.api.updateCardCustomFields(state.currentBoardId, currentDetailTaskId, values);
    showToast('Campos personalizados guardados.', 'success');
    await loadCardCustomFields(currentDetailTaskId);
  } catch (error) {
    showToast(error.message || 'No se pudieron guardar los campos personalizados.', 'error');
  } finally {
    button.disabled = false;
  }
}

async function loadCardCustomFields(taskId) {
  const container = document.getElementById('detail-custom-fields-content');
  if (!container) return;
  try {
    const result = await window.api.getCardCustomFields(state.currentBoardId, taskId);
    if (currentDetailTaskId !== taskId) return;
    if (result.fields.length === 0) {
      container.innerHTML = '<p class="detail-notes-empty">No hay campos personalizados en este tablero.</p>';
      return;
    }
    const needsParticipants = result.fields.some((field) => ['member', 'members'].includes(field.field_type));
    const [participants, project] = await Promise.all([
      needsParticipants ? loadAllProjectParticipants(state.currentBoardId) : Promise.resolve([]),
      result.fields.some((field) => field.field_type === 'currency')
        ? window.api.getBoardProject(state.currentBoardId)
        : Promise.resolve({ settings: null })
    ]);
    if (currentDetailTaskId !== taskId) return;
    const currency = project.settings?.currency || 'USD';
    container.innerHTML = `<form id="detail-custom-fields-form" class="custom-field-values-form">
      ${result.fields.map((definition) => `<div class="custom-field-value-row" data-field-id="${definition.id}" data-field-type="${definition.field_type}" data-dirty="false">
        <label>${escapeHtml(definition.name)}${definition.is_required ? ' <span class="required">*</span>' : ''}</label>
        ${renderCustomFieldControl(definition, participants, currency, !result.can_edit)}
      </div>`).join('')}
      ${result.can_edit ? '<button class="btn btn-accent btn-sm" type="submit"><i class="fas fa-save"></i> Guardar campos</button>' : ''}
    </form>`;
    const form = document.getElementById('detail-custom-fields-form');
    if (result.can_edit) {
      form.addEventListener('input', (event) => {
        event.target.closest('.custom-field-value-row')?.setAttribute('data-dirty', 'true');
      });
      form.addEventListener('change', (event) => {
        event.target.closest('.custom-field-value-row')?.setAttribute('data-dirty', 'true');
      });
      form.addEventListener('submit', saveCardCustomFields);
    }
  } catch (error) {
    if (currentDetailTaskId === taskId) {
      container.innerHTML = '<p class="checklist-error">No se pudieron cargar los campos personalizados.</p>';
    }
  }
}

const cardTypeLabels = {
  activity: 'Actividad',
  milestone: 'Hito',
  governance_reference: 'Referencia de gobernanza',
  sprint_control: 'Control de sprint'
};
const acceptanceStatusLabels = {
  not_applicable: 'No aplica',
  pending_review: 'Pendiente de revisión',
  accepted: 'Aceptado',
  rejected: 'Rechazado',
  changes_requested: 'Cambios solicitados'
};

function projectPlanningParticipantOptions(participants, selectedId) {
  return [
    '<option value="">Sin asignar</option>',
    ...participants.map((participant) => `<option value="${participant.id}" ${Number(participant.id) === Number(selectedId) ? 'selected' : ''}>${escapeHtml(participant.display_name)}</option>`)
  ].join('');
}

function renderCardProjectPlanning(planning, sprints, participants) {
  const container = document.getElementById('detail-project-planning-content');
  const deliverable = planning.deliverable;
  const selectedSprints = new Set(planning.sprints.map((sprint) => String(sprint.id)));
  const disabled = planning.can_edit ? '' : 'disabled';
  container.innerHTML = `<form id="detail-project-planning-form" class="card-planning-form">
    <div class="card-planning-status ${planning.completed_at ? 'is-complete' : ''}">
      <i class="fas ${planning.completed_at ? 'fa-check-circle' : 'fa-circle'}"></i>
      <span>Tarjeta ${planning.completed_at ? 'completada' : 'pendiente'} · La aceptación del entregable se controla por separado.</span>
    </div>
    <div class="project-form-grid">
      <div class="form-group">
        <label for="planning-card-type">Tipo de tarjeta</label>
        <select class="form-select" id="planning-card-type" ${disabled}>${Object.entries(cardTypeLabels).map(([value, label]) => `<option value="${value}" ${planning.card_type === value ? 'selected' : ''}>${label}</option>`).join('')}</select>
      </div>
      <fieldset class="planning-sprints project-field-wide">
        <legend>Sprints</legend>
        ${sprints.length ? sprints.map((sprint) => `<label><input type="checkbox" name="planning-sprint" value="${sprint.id}" ${selectedSprints.has(String(sprint.id)) ? 'checked' : ''} ${disabled}> ${escapeHtml(sprint.name)}</label>`).join('') : '<span class="form-help">No hay sprints configurados.</span>'}
      </fieldset>
      <label class="planning-deliverable-toggle project-field-wide"><input id="planning-has-deliverable" type="checkbox" ${deliverable ? 'checked' : ''} ${disabled}> Esta tarjeta tiene un entregable o revisión</label>
    </div>
    <div id="planning-deliverable-fields" class="project-form-grid ${deliverable ? '' : 'hidden'}">
      <div class="form-group project-field-wide">
        <label for="planning-deliverable-title">Entregable</label>
        <textarea class="form-textarea" id="planning-deliverable-title" maxlength="2000" rows="2" ${disabled}>${escapeHtml(deliverable?.title || '')}</textarea>
      </div>
      <div class="form-group">
        <label for="planning-classification">Clasificación</label>
        <input class="form-input" id="planning-classification" maxlength="100" value="${escapeAttribute(deliverable?.classification || 'entregable')}" ${disabled}>
      </div>
      <div class="form-group">
        <label for="planning-acceptance">Aceptación</label>
        <select class="form-select" id="planning-acceptance" ${disabled}>${Object.entries(acceptanceStatusLabels).map(([value, label]) => `<option value="${value}" ${deliverable?.acceptance_status === value ? 'selected' : ''}>${label}</option>`).join('')}</select>
      </div>
      <label class="planning-check"><input id="planning-required" type="checkbox" ${deliverable?.is_required ? 'checked' : ''} ${disabled}> Entregable obligatorio</label>
      <label class="planning-check"><input id="planning-counts" type="checkbox" ${deliverable?.counts_as_deliverable ? 'checked' : ''} ${disabled}> Contabilizar como entregable</label>
      <div class="form-group project-field-wide">
        <label for="planning-evidence">Evidencias requeridas</label>
        <textarea class="form-textarea" id="planning-evidence" rows="3" placeholder="Una evidencia por línea" ${disabled}>${escapeHtml((deliverable?.evidence_required || []).join('\n'))}</textarea>
      </div>
      <div class="form-group">
        <label for="planning-reviewer">Persona revisora</label>
        <select class="form-select" id="planning-reviewer" ${disabled}>${projectPlanningParticipantOptions(participants, deliverable?.reviewer_participant_id)}</select>
      </div>
      <div class="form-group">
        <label for="planning-reviewed-at">Fecha de revisión</label>
        <input class="form-input" id="planning-reviewed-at" type="datetime-local" value="${escapeAttribute(toLocalDateTimeInput(deliverable?.reviewed_at))}" ${disabled}>
      </div>
      <div class="form-group project-field-wide">
        <label for="planning-review-comments">Observaciones de revisión</label>
        <textarea class="form-textarea" id="planning-review-comments" maxlength="10000" rows="3" ${disabled}>${escapeHtml(deliverable?.review_comments || '')}</textarea>
      </div>
    </div>
    ${planning.can_edit ? '<button class="btn btn-accent btn-sm" type="submit"><i class="fas fa-save"></i> Guardar planificación</button>' : ''}
  </form>`;
  if (!planning.can_edit) return;
  document.getElementById('planning-has-deliverable').addEventListener('change', (event) => {
    document.getElementById('planning-deliverable-fields').classList.toggle('hidden', !event.target.checked);
  });
  document.getElementById('detail-project-planning-form').addEventListener('submit', saveCardProjectPlanning);
}

async function loadCardProjectPlanning(taskId) {
  const container = document.getElementById('detail-project-planning-content');
  if (!container) return;
  try {
    const [planning, sprintResult, participants] = await Promise.all([
      window.api.getCardProjectPlanning(state.currentBoardId, taskId),
      window.api.getProjectSprints(state.currentBoardId),
      loadAllProjectParticipants(state.currentBoardId)
    ]);
    if (currentDetailTaskId !== taskId) return;
    renderCardProjectPlanning(planning, sprintResult.items, participants);
  } catch (error) {
    if (currentDetailTaskId === taskId) {
      container.innerHTML = '<p class="checklist-error">No se pudo cargar la planificación del proyecto.</p>';
    }
  }
}

async function saveCardProjectPlanning(event) {
  event.preventDefault();
  const hasDeliverable = document.getElementById('planning-has-deliverable').checked;
  const nullableText = (elementId) => document.getElementById(elementId).value.trim() || null;
  const payload = {
    card_type: document.getElementById('planning-card-type').value,
    sprint_ids: [...document.querySelectorAll('[name="planning-sprint"]:checked')].map((input) => Number(input.value)),
    deliverable: hasDeliverable ? {
      title: nullableText('planning-deliverable-title'),
      is_required: document.getElementById('planning-required').checked,
      classification: document.getElementById('planning-classification').value.trim(),
      counts_as_deliverable: document.getElementById('planning-counts').checked,
      evidence_required: document.getElementById('planning-evidence').value
        .split('\n').map((value) => value.trim()).filter(Boolean),
      acceptance_status: document.getElementById('planning-acceptance').value,
      reviewer_participant_id: document.getElementById('planning-reviewer').value
        ? Number(document.getElementById('planning-reviewer').value)
        : null,
      reviewed_at: toUtcDateTime(document.getElementById('planning-reviewed-at').value),
      review_comments: nullableText('planning-review-comments')
    } : null
  };
  const button = event.currentTarget.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    await window.api.updateCardProjectPlanning(state.currentBoardId, currentDetailTaskId, payload);
    showToast('Planificación de la tarjeta guardada.', 'success');
    await loadCardProjectPlanning(currentDetailTaskId);
  } catch (error) {
    showToast(error.message || 'No se pudo guardar la planificación.', 'error');
  } finally {
    button.disabled = false;
  }
}

function renderCardDependencies(dependencies, taskId) {
  const container = document.getElementById('detail-dependencies-content');
  const selectedIds = new Set(
    dependencies.predecessors.map((dependency) => Number(dependency.predecessor_task_id))
  );
  const candidates = state.tasks
    .filter((task) => Number(task.id) !== Number(taskId))
    .sort((left, right) => left.name.localeCompare(right.name, 'es'));
  const disabled = dependencies.can_edit ? '' : 'disabled';
  container.innerHTML = `<form id="detail-dependencies-form" class="card-dependencies-form">
    <p class="form-help">La tarjeta comenzará después de que terminen sus predecesoras.</p>
    <fieldset class="planning-sprints dependency-options">
      <legend>Depende de</legend>
      ${candidates.length ? candidates.map((task) => `<label><input type="checkbox" name="dependency-predecessor" value="${task.id}" ${selectedIds.has(Number(task.id)) ? 'checked' : ''} ${disabled}> ${escapeHtml(task.name)}</label>`).join('') : '<span class="form-help">No hay otras tarjetas disponibles.</span>'}
    </fieldset>
    <div class="dependency-successors">
      <strong>Bloquea a</strong>
      ${dependencies.successors.length
        ? `<ul>${dependencies.successors.map((dependency) => `<li>${escapeHtml(dependency.successor_name)}</li>`).join('')}</ul>`
        : '<span class="form-help">No bloquea otras tarjetas.</span>'}
    </div>
    ${dependencies.can_edit ? '<button class="btn btn-accent btn-sm" type="submit"><i class="fas fa-save"></i> Guardar dependencias</button>' : ''}
  </form>`;
  if (dependencies.can_edit) {
    document.getElementById('detail-dependencies-form').addEventListener('submit', saveCardDependencies);
  }
}

async function loadCardDependencies(taskId) {
  const container = document.getElementById('detail-dependencies-content');
  if (!container) return;
  try {
    const dependencies = await window.api.getCardDependencies(state.currentBoardId, taskId);
    if (currentDetailTaskId !== taskId) return;
    renderCardDependencies(dependencies, taskId);
  } catch (error) {
    if (currentDetailTaskId === taskId) {
      container.innerHTML = '<p class="checklist-error">No se pudieron cargar las dependencias.</p>';
    }
  }
}

async function saveCardDependencies(event) {
  event.preventDefault();
  const dependencies = [...document.querySelectorAll('[name="dependency-predecessor"]:checked')]
    .map((input) => ({
      predecessor_task_id: Number(input.value),
      dependency_type: 'finish_to_start'
    }));
  const button = event.currentTarget.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    await window.api.updateCardDependencies(state.currentBoardId, currentDetailTaskId, dependencies);
    showToast('Dependencias guardadas.', 'success');
    await loadCardDependencies(currentDetailTaskId);
  } catch (error) {
    showToast(error.message || 'No se pudieron guardar las dependencias.', 'error');
  } finally {
    button.disabled = false;
  }
}

function renderCardResources(resources) {
  const container = document.getElementById('detail-resources-content');
  const selectedIds = new Set(resources.selected.map((resource) => Number(resource.id)));
  const disabled = resources.can_edit ? '' : 'disabled';
  container.innerHTML = `<form id="detail-resources-form" class="card-dependencies-form">
    <fieldset class="planning-sprints dependency-options">
      <legend>Recursos asignados</legend>
      ${resources.available.length ? resources.available.map((resource) => `<label><input type="checkbox" name="card-resource" value="${resource.id}" ${selectedIds.has(Number(resource.id)) ? 'checked' : ''} ${disabled}> ${escapeHtml(resource.name)}${resource.is_critical ? ' · Crítico' : ''}</label>`).join('') : '<span class="form-help">No hay recursos configurados.</span>'}
    </fieldset>
    ${resources.can_edit ? '<button class="btn btn-accent btn-sm" type="submit"><i class="fas fa-save"></i> Guardar recursos</button>' : ''}
  </form>`;
  if (resources.can_edit) {
    document.getElementById('detail-resources-form').addEventListener('submit', saveCardResources);
  }
}

async function loadCardResources(taskId) {
  const container = document.getElementById('detail-resources-content');
  if (!container) return;
  try {
    const resources = await window.api.getCardResources(state.currentBoardId, taskId);
    if (currentDetailTaskId === taskId) renderCardResources(resources);
  } catch (error) {
    if (currentDetailTaskId === taskId) {
      container.innerHTML = '<p class="checklist-error">No se pudieron cargar los recursos.</p>';
    }
  }
}

async function saveCardResources(event) {
  event.preventDefault();
  const resourceIds = [...document.querySelectorAll('[name="card-resource"]:checked')]
    .map((input) => Number(input.value));
  const button = event.currentTarget.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    await window.api.updateCardResources(state.currentBoardId, currentDetailTaskId, resourceIds);
    showToast('Recursos de la tarjeta guardados.', 'success');
    await loadCardResources(currentDetailTaskId);
  } catch (error) {
    showToast(error.message || 'No se pudieron guardar los recursos.', 'error');
  } finally {
    button.disabled = false;
  }
}

const paymentStatusLabels = {
  not_applicable: 'No aplica', not_recorded: 'No registrado', pending: 'Pendiente',
  partial: 'Pago parcial', paid: 'Pagado'
};
function renderCardFinancial(result) {
  const container = document.getElementById('detail-financial-content');
  const financial = result.financial || { currency: 'USD', planned_cost: null, actual_cost: null, payment_status: 'not_recorded', cost_variance: null };
  const disabled = result.can_edit ? '' : 'disabled';
  container.innerHTML = `<form id="detail-financial-form" class="card-planning-form"><div class="project-form-grid">
    <div class="form-group"><label for="card-financial-currency">Moneda</label><input class="form-input" id="card-financial-currency" maxlength="3" value="${escapeAttribute(financial.currency)}" ${disabled} required></div>
    <div class="form-group"><label for="card-planned-cost">Costo planificado</label><input class="form-input" id="card-planned-cost" type="number" min="0" step="0.01" value="${financial.planned_cost ?? ''}" ${disabled}></div>
    <div class="form-group"><label for="card-actual-cost">Costo real</label><input class="form-input" id="card-actual-cost" type="number" min="0" step="0.01" value="${financial.actual_cost ?? ''}" ${disabled}></div>
    <div class="form-group"><label for="card-payment-status">Estado de pago</label><select class="form-select" id="card-payment-status" ${disabled}>${Object.entries(paymentStatusLabels).map(([value,label]) => `<option value="${value}" ${financial.payment_status === value ? 'selected' : ''}>${label}</option>`).join('')}</select></div>
  </div><p class="form-help">Variación calculada: ${financial.cost_variance === null ? 'Sin datos suficientes' : `${escapeHtml(financial.currency)} ${Number(financial.cost_variance).toFixed(2)}`}</p>
  ${result.can_edit ? '<button class="btn btn-accent btn-sm" type="submit"><i class="fas fa-save"></i> Guardar costos</button>' : ''}</form>`;
  if (result.can_edit) document.getElementById('detail-financial-form').addEventListener('submit', saveCardFinancial);
}
async function loadCardFinancial(taskId) {
  const container = document.getElementById('detail-financial-content'); if (!container) return;
  try { const result = await window.api.getCardFinancial(state.currentBoardId, taskId); if (currentDetailTaskId === taskId) renderCardFinancial(result); }
  catch { if (currentDetailTaskId === taskId) container.innerHTML = '<p class="checklist-error">No se pudieron cargar los costos.</p>'; }
}
async function saveCardFinancial(event) {
  event.preventDefault();
  const numberOrNull = (id) => document.getElementById(id).value === '' ? null : Number(document.getElementById(id).value);
  try {
    await window.api.updateCardFinancial(state.currentBoardId, currentDetailTaskId, {
      currency: document.getElementById('card-financial-currency').value.trim().toUpperCase(),
      planned_cost: numberOrNull('card-planned-cost'), actual_cost: numberOrNull('card-actual-cost'),
      payment_status: document.getElementById('card-payment-status').value
    });
    showToast('Costos guardados.', 'success'); await loadCardFinancial(currentDetailTaskId);
  } catch (error) { showToast(error.message || 'No se pudieron guardar los costos.', 'error'); }
}

function openTaskDetailModal(taskId) {
  const task = state.tasks.find(t => t.id === taskId);
  if (!task) return;
  currentDetailTaskId = taskId;

  const materiaColor = getMateriaColor(task.materia);
  const estadoColor = getEstadoColor(task.estado);
  const priorityColor = getPriorityColor(task.priority);
  const priorityIcon = state.priorities?.find(priority => priority.name === task.priority)?.icon || '';

  const body = document.getElementById('detail-body');
  body.innerHTML = `
    ${task.coverUrl
      ? `<img class="detail-cover detail-cover-image" src="${escapeAttribute(task.coverUrl)}" alt="Portada de la tarjeta">`
      : task.coverColor ? `<div class="detail-cover" style="background:${task.coverColor};" aria-label="Portada de color"></div>` : ''}
    <div class="detail-title">${escapeHtml(task.name)}</div>
    <div class="detail-grid">
      <div class="detail-row">
        <span class="detail-label">${escapeHtml(state.subjectLabel)}</span>
        <span class="detail-value">
          ${task.materia ? `<span class="detail-badge" style="background:${materiaColor};">${escapeHtml(task.materia)}</span>` : '<span style="color:var(--text-muted);">— Sin asignar —</span>'}
        </span>
      </div>
      <div class="detail-row">
        <span class="detail-label">Estado</span>
        <span class="detail-value"><span class="detail-badge" style="background:${estadoColor};">${escapeHtml(task.estado)}</span></span>
      </div>
      <div class="detail-row">
        <span class="detail-label">Prioridad</span>
        <span class="detail-value"><span class="detail-badge" style="background:${priorityColor};">${escapeHtml(priorityIcon)} ${escapeHtml(task.priority)}</span></span>
      </div>
      <div class="detail-row">
        <span class="detail-label">Etiquetas</span>
        <span class="detail-value">${task.labels.length ? renderTaskLabels(task, 12) : '<span style="color:var(--text-muted);">— Sin etiquetas —</span>'}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">Inicio</span>
        <span class="detail-value">${task.startAt ? `<i class="far fa-calendar" style="margin-right:4px;"></i>${formatDate(task.startAt)}` : '<span style="color:var(--text-muted);">— Sin inicio —</span>'}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">Vencimiento</span>
        <span class="detail-value">${task.fecha ? `<i class="far fa-clock" style="margin-right:4px;"></i>${formatDate(task.fecha)}` : '<span style="color:var(--text-muted);">— Sin vencimiento —</span>'}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">Recordatorio</span>
        <span class="detail-value">${task.reminderMinutesBefore === null || task.reminderMinutesBefore === undefined ? '— Sin recordatorio —' : escapeHtml(formatReminder(task.reminderMinutesBefore))}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">Progreso</span>
        <span class="detail-value">${task.isCompleted ? '<span class="detail-badge completed-badge"><i class="fas fa-check"></i> Completada</span>' : 'Pendiente'}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">Responsables</span>
        <span class="detail-value detail-members">${renderTaskMemberAvatars(task, 8)}</span>
      </div>
    </div>
    <section class="detail-project-planning-section" aria-labelledby="detail-project-planning-title">
      <div class="detail-custom-fields-header">
        <h3 id="detail-project-planning-title"><i class="fas fa-flag-checkered"></i> Planificación y entregable</h3>
      </div>
      <div id="detail-project-planning-content" aria-live="polite"><p class="detail-notes-empty">Cargando planificación…</p></div>
    </section>
    <section class="detail-project-planning-section" aria-labelledby="detail-dependencies-title">
      <div class="detail-custom-fields-header">
        <h3 id="detail-dependencies-title"><i class="fas fa-link"></i> Dependencias</h3>
      </div>
      <div id="detail-dependencies-content" aria-live="polite"><p class="detail-notes-empty">Cargando dependencias…</p></div>
    </section>
    <section class="detail-project-planning-section" aria-labelledby="detail-resources-title">
      <div class="detail-custom-fields-header">
        <h3 id="detail-resources-title"><i class="fas fa-toolbox"></i> Recursos</h3>
      </div>
      <div id="detail-resources-content" aria-live="polite"><p class="detail-notes-empty">Cargando recursos…</p></div>
    </section>
    <section class="detail-project-planning-section" aria-labelledby="detail-financial-title"><div class="detail-custom-fields-header"><h3 id="detail-financial-title"><i class="fas fa-coins"></i> Costos</h3></div><div id="detail-financial-content" aria-live="polite"><p class="detail-notes-empty">Cargando costos…</p></div></section>
    <section class="detail-custom-fields-section" aria-labelledby="detail-custom-fields-title">
      <div class="detail-custom-fields-header">
        <h3 id="detail-custom-fields-title"><i class="fas fa-table-list"></i> Campos personalizados</h3>
      </div>
      <div id="detail-custom-fields-content" aria-live="polite"><p class="detail-notes-empty">Cargando campos…</p></div>
    </section>
    <div class="detail-notes-section">
      <div class="detail-notes-header"><i class="far fa-file-alt"></i> Descripción</div>
      ${task.description && task.description.trim() ? `<div class="detail-notes-content">${escapeHtml(task.description)}</div>` : '<p class="detail-notes-empty">No hay una descripción todavía.</p>'}
    </div>
    <section class="detail-location-section" aria-labelledby="detail-location-title">
      <div class="detail-location-header">
        <h3 id="detail-location-title"><i class="fas fa-map-marker-alt"></i> Ubicación</h3>
      </div>
      <div id="detail-location-content"></div>
    </section>
    <section class="detail-attachments-section" aria-labelledby="detail-attachments-title">
      <div class="detail-attachments-header">
        <h3 id="detail-attachments-title"><i class="fas fa-paperclip"></i> Adjuntos</h3>
      </div>
      ${canWriteCurrentBoard() ? `
        <div id="attachment-dropzone" class="attachment-dropzone" tabindex="0" role="button" aria-label="Seleccionar o soltar archivos">
          <i class="fas fa-cloud-upload-alt"></i>
          <span>Arrastra archivos aquí o <strong>selecciónalos</strong></span>
          <small>Imágenes, PDF y Office · máximo 10 MB por archivo</small>
          <input id="attachment-file-input" type="file" multiple hidden accept=".jpg,.jpeg,.png,.gif,.webp,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv">
        </div>
        <div id="attachment-upload-list" class="attachment-upload-list" aria-live="polite"></div>
        <form id="attachment-link-form" class="attachment-link-form">
          <label class="sr-only" for="attachment-link-name">Nombre del enlace</label>
          <input id="attachment-link-name" class="form-input" maxlength="255" placeholder="Nombre del enlace" required>
          <label class="sr-only" for="attachment-link-url">URL del enlace</label>
          <input id="attachment-link-url" class="form-input" type="url" maxlength="2048" placeholder="https://…" required>
          <button class="btn btn-ghost btn-sm" type="submit"><i class="fas fa-link"></i> Agregar enlace</button>
        </form>` : ''}
      <div id="detail-attachments-list" class="detail-attachments-list" aria-live="polite">
        <p class="detail-notes-empty">Cargando adjuntos…</p>
      </div>
    </section>
    <section class="detail-checklists-section" aria-labelledby="detail-checklists-title">
      <div class="detail-checklists-header">
        <h3 id="detail-checklists-title"><i class="fas fa-check-square"></i> Checklists</h3>
      </div>
      <div id="detail-checklists-list" class="detail-checklists-list" aria-live="polite">
        <p class="detail-notes-empty">Cargando checklists…</p>
      </div>
      ${canWriteCurrentBoard() ? `
        <form id="detail-checklist-form" class="checklist-add-form">
          <label class="sr-only" for="detail-checklist-title-input">Título del nuevo checklist</label>
          <input id="detail-checklist-title-input" class="form-input" maxlength="255" placeholder="Nuevo checklist…" required>
          <button class="btn btn-accent btn-sm" type="submit"><i class="fas fa-plus"></i> Agregar</button>
        </form>` : ''}
    </section>
    <section class="detail-timeline-section" aria-labelledby="detail-timeline-title">
      <div class="detail-timeline-header">
        <h3 id="detail-timeline-title"><i class="far fa-comments"></i> Comentarios y actividad</h3>
      </div>
      ${canWriteCurrentBoard() ? `
        <form id="detail-comment-form" class="comment-form">
          <label class="sr-only" for="detail-comment-content">Escribe un comentario</label>
          <textarea id="detail-comment-content" class="form-textarea" maxlength="10000" rows="3" placeholder="Escribe un comentario…" required></textarea>
          ${renderMentionPicker([])}
          <div class="comment-form-actions">
            <span class="form-help">Puedes mencionar miembros con los botones @.</span>
            <button class="btn btn-accent btn-sm" type="submit"><i class="fas fa-paper-plane"></i> Comentar</button>
          </div>
        </form>` : ''}
      <div id="detail-timeline-list" class="detail-timeline-list" aria-live="polite">
        <p class="detail-notes-empty">Cargando actividad…</p>
      </div>
      <button id="detail-timeline-more" class="btn btn-ghost btn-sm hidden" type="button">Cargar anteriores</button>
    </section>`;

  document.getElementById('modal-task-detail').classList.remove('hidden');
  loadCardProjectPlanning(taskId);
  loadCardDependencies(taskId);
  loadCardResources(taskId);
  loadCardFinancial(taskId);
  loadCardCustomFields(taskId);
  renderTaskLocation(taskId);
  loadDetailAttachments(taskId);
  loadDetailChecklists(taskId);
  loadCardTimeline(taskId);
}

function closeTaskDetailModal() {
  activeAttachmentUploads.forEach((controller) => controller.abort());
  activeAttachmentUploads.clear();
  clearTimeout(locationSearchTimer);
  locationSearchTimer = null;
  locationSearchSequence += 1;
  selectedLocationToken = null;
  document.getElementById('modal-task-detail').classList.add('hidden');
  currentDetailTaskId = null;
  currentTimeline = { taskId: null, items: [], pagination: null };
}

let locationSearchTimer = null;
let locationSearchSequence = 0;
let selectedLocationToken = null;

function getNavigationUrl(task) {
  if (task.latitude !== null && task.longitude !== null) {
    return `https://www.openstreetmap.org/?mlat=${encodeURIComponent(task.latitude)}&mlon=${encodeURIComponent(task.longitude)}#map=16/${encodeURIComponent(task.latitude)}/${encodeURIComponent(task.longitude)}`;
  }
  return `https://www.openstreetmap.org/search?query=${encodeURIComponent(task.addressText)}`;
}

function getEmbeddedMapUrl(task) {
  const latitude = Number(task.latitude);
  const longitude = Number(task.longitude);
  const latitudeDelta = 0.006;
  const longitudeDelta = 0.009;
  const bbox = [
    longitude - longitudeDelta,
    latitude - latitudeDelta,
    longitude + longitudeDelta,
    latitude + latitudeDelta
  ].join(',');
  const url = new URL('https://www.openstreetmap.org/export/embed.html');
  url.searchParams.set('bbox', bbox);
  url.searchParams.set('layer', 'mapnik');
  url.searchParams.set('marker', `${latitude},${longitude}`);
  return url.toString();
}

function updateTaskLocationState(taskId, location) {
  const task = state.tasks.find((candidate) => candidate.id === taskId);
  if (!task) return;
  task.addressText = location.address_text || '';
  task.locationName = location.location_name || '';
  task.placeId = location.place_id || null;
  task.latitude = location.latitude === null ? null : Number(location.latitude);
  task.longitude = location.longitude === null ? null : Number(location.longitude);
}

function renderLocationSuggestions(taskId, result) {
  const list = document.getElementById('location-suggestions');
  const help = document.getElementById('location-search-help');
  if (!list || currentDetailTaskId !== taskId) return;
  if (!result.provider_available) {
    list.innerHTML = '';
    help.textContent = 'El autocompletado no está disponible. Puedes guardar la dirección como texto libre.';
    return;
  }
  help.textContent = result.items.length
    ? 'Selecciona un resultado para guardar coordenadas exactas.'
    : 'No encontramos coincidencias. Puedes guardar el texto tal como está.';
  list.innerHTML = result.items.map((location, index) => `
    <button type="button" data-location-index="${index}">
      <strong>${escapeHtml(location.location_name || location.address_text)}</strong>
      <span>${escapeHtml(location.address_text)}</span>
    </button>`).join('');
  list.querySelectorAll('[data-location-index]').forEach((button) => {
    button.addEventListener('click', () => {
      const location = result.items[Number(button.dataset.locationIndex)];
      const input = document.getElementById('location-address-input');
      if (!location || !input) return;
      input.value = location.address_text;
      selectedLocationToken = location.selection_token;
      list.innerHTML = '';
      help.textContent = `Ubicación seleccionada: ${location.location_name || location.address_text}`;
    });
  });
}

async function searchLocations(taskId, query, sequence) {
  try {
    const result = await window.api.searchTaskLocations(state.currentBoardId, taskId, query);
    if (sequence !== locationSearchSequence) return;
    renderLocationSuggestions(taskId, result);
  } catch (error) {
    if (sequence !== locationSearchSequence) return;
    const help = document.getElementById('location-search-help');
    if (help) help.textContent = error.message || 'No se pudo buscar la dirección. Puedes guardar texto libre.';
  }
}

function bindLocationEditor(taskId) {
  const form = document.getElementById('location-form');
  const input = document.getElementById('location-address-input');
  const removeButton = document.getElementById('location-remove');
  if (!form || !input) return;
  input.addEventListener('input', () => {
    selectedLocationToken = null;
    locationSearchSequence += 1;
    const sequence = locationSearchSequence;
    clearTimeout(locationSearchTimer);
    const query = input.value.trim();
    const list = document.getElementById('location-suggestions');
    if (query.length < 3) {
      if (list) list.innerHTML = '';
      return;
    }
    const help = document.getElementById('location-search-help');
    if (help) help.textContent = 'Buscando ubicaciones…';
    locationSearchTimer = setTimeout(() => searchLocations(taskId, query, sequence), 350);
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const addressText = input.value.trim();
    if (!addressText) return;
    try {
      const location = await window.api.updateTaskLocation(state.currentBoardId, taskId, {
        address_text: addressText,
        ...(selectedLocationToken ? { selection_token: selectedLocationToken } : {})
      });
      updateTaskLocationState(taskId, location);
      selectedLocationToken = null;
      refreshCurrentView();
      renderTaskLocation(taskId);
      showToast(location.latitude === null ? 'Dirección guardada como texto' : 'Ubicación guardada', 'success');
    } catch (error) {
      showToast(error.message || 'No se pudo guardar la ubicación', 'error');
    }
  });
  removeButton?.addEventListener('click', async () => {
    if (!await showConfirmModal('¿Quitar la ubicación de esta tarjeta?')) return;
    try {
      const location = await window.api.updateTaskLocation(
        state.currentBoardId,
        taskId,
        { address_text: null }
      );
      updateTaskLocationState(taskId, location);
      refreshCurrentView();
      renderTaskLocation(taskId);
      showToast('Ubicación eliminada', 'success');
    } catch (error) {
      showToast(error.message || 'No se pudo eliminar la ubicación', 'error');
    }
  });
}

function renderTaskLocation(taskId) {
  const container = document.getElementById('detail-location-content');
  const task = state.tasks.find((candidate) => candidate.id === taskId);
  if (!container || !task || currentDetailTaskId !== taskId) return;
  selectedLocationToken = null;
  const hasCoordinates = task.latitude !== null && task.longitude !== null;
  const currentLocation = task.addressText ? `
    <div class="location-summary">
      <div class="location-summary-text">
        <strong>${escapeHtml(task.locationName || task.addressText)}</strong>
        ${task.locationName && task.locationName !== task.addressText ? `<span>${escapeHtml(task.addressText)}</span>` : ''}
      </div>
      <a class="btn btn-ghost btn-sm" href="${escapeAttribute(getNavigationUrl(task))}" target="_blank" rel="noopener noreferrer"><i class="fas fa-directions"></i> Abrir mapa</a>
      ${hasCoordinates ? '<button id="location-load-map" class="btn btn-ghost btn-sm" type="button"><i class="fas fa-map"></i> Cargar mini mapa</button>' : ''}
    </div>
    ${hasCoordinates ? '<div id="location-map-container" class="location-map-container"><p>El mapa se carga solo cuando lo solicitas para proteger la privacidad de la ubicación.</p></div>' : '<p class="location-text-only"><i class="fas fa-info-circle"></i> Dirección guardada como texto libre, sin coordenadas.</p>'}` : '<p class="detail-notes-empty">Esta tarjeta no tiene una ubicación.</p>';
  const editor = canWriteCurrentBoard() ? `
    <form id="location-form" class="location-form" autocomplete="off">
      <label for="location-address-input">${task.addressText ? 'Corregir dirección' : 'Añadir dirección'}</label>
      <div class="location-input-row">
        <input id="location-address-input" class="form-input" maxlength="500" value="${escapeAttribute(task.addressText)}" placeholder="Calle, ciudad o lugar" required aria-describedby="location-search-help">
        <button class="btn btn-accent btn-sm" type="submit">Guardar</button>
        ${task.addressText ? '<button id="location-remove" class="btn btn-ghost btn-sm" type="button">Quitar</button>' : ''}
      </div>
      <span id="location-search-help" class="form-help">Escribe al menos 3 caracteres para buscar o guarda texto libre.</span>
      <div id="location-suggestions" class="location-suggestions"></div>
    </form>` : '';
  container.innerHTML = `${currentLocation}${editor}`;
  bindLocationEditor(taskId);
  document.getElementById('location-load-map')?.addEventListener('click', () => {
    const mapContainer = document.getElementById('location-map-container');
    if (!mapContainer) return;
    mapContainer.innerHTML = `<iframe title="Mapa de ${escapeAttribute(task.locationName || task.addressText)}" src="${escapeAttribute(getEmbeddedMapUrl(task))}" loading="lazy" referrerpolicy="strict-origin-when-cross-origin"></iframe>
      <small>Mapa © colaboradores de OpenStreetMap.</small>`;
  }, { once: true });
}

function formatAttachmentSize(sizeBytes) {
  const size = Number(sizeBytes);
  if (!Number.isFinite(size) || size <= 0) return '';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function attachmentIcon(attachment) {
  if (attachment.kind === 'external_link') return 'fa-link';
  if (attachment.mime_type?.startsWith('image/')) return 'fa-file-image';
  if (attachment.mime_type === 'application/pdf') return 'fa-file-pdf';
  if (attachment.extension?.startsWith('xls')) return 'fa-file-excel';
  if (attachment.extension?.startsWith('doc')) return 'fa-file-word';
  if (attachment.extension?.startsWith('ppt')) return 'fa-file-powerpoint';
  return 'fa-file-alt';
}

function renderDetailAttachments(taskId, attachments) {
  const container = document.getElementById('detail-attachments-list');
  if (!container || currentDetailTaskId !== taskId) return;
  if (attachments.length === 0) {
    container.innerHTML = '<p class="detail-notes-empty">No hay adjuntos todavía.</p>';
    return;
  }
  const canWrite = canWriteCurrentBoard();
  container.innerHTML = attachments.map((attachment) => {
    const metadata = [
      attachment.kind === 'file' ? formatAttachmentSize(attachment.size_bytes) : 'Enlace externo',
      attachment.uploader_name ? `por ${attachment.uploader_name}` : '',
      formatDate(attachment.created_at)
    ].filter(Boolean).join(' · ');
    const imagePreview = attachment.mime_type?.startsWith('image/')
      ? `<button class="attachment-preview is-loading" type="button" data-action="open" aria-label="Abrir ${escapeAttribute(attachment.display_name)}"><i class="fas fa-spinner fa-spin"></i></button>`
      : `<button class="attachment-preview attachment-file-icon" type="button" data-action="open" aria-label="Abrir ${escapeAttribute(attachment.display_name)}"><i class="fas ${attachmentIcon(attachment)}"></i></button>`;
    return `<article class="attachment-row" data-attachment-id="${attachment.id}" data-kind="${attachment.kind}">
      ${imagePreview}
      <div class="attachment-main">
        <button class="attachment-name" type="button" data-action="open">${escapeHtml(attachment.display_name)}</button>
        <span class="attachment-metadata">${escapeHtml(metadata)}</span>
      </div>
      <div class="attachment-actions">
        ${canWrite && attachment.mime_type?.startsWith('image/') ? `<button type="button" data-action="cover" title="${state.tasks.find((task) => task.id === taskId)?.coverAttachmentId === attachment.id ? 'Quitar portada' : 'Usar como portada'}" aria-label="${state.tasks.find((task) => task.id === taskId)?.coverAttachmentId === attachment.id ? 'Quitar imagen de portada' : 'Usar imagen como portada'}"><i class="fas ${state.tasks.find((task) => task.id === taskId)?.coverAttachmentId === attachment.id ? 'fa-times-circle' : 'fa-image'}"></i></button>` : ''}
        <button type="button" data-action="open" title="${attachment.kind === 'file' ? 'Descargar' : 'Abrir enlace'}" aria-label="${attachment.kind === 'file' ? 'Descargar' : 'Abrir enlace'}"><i class="fas ${attachment.kind === 'file' ? 'fa-download' : 'fa-external-link-alt'}"></i></button>
        ${canWrite ? `<button type="button" data-action="rename" title="Renombrar" aria-label="Renombrar adjunto"><i class="fas fa-pen"></i></button>
          <button type="button" data-action="delete" title="Eliminar" aria-label="Eliminar adjunto"><i class="fas fa-trash-alt"></i></button>` : ''}
      </div>
    </article>`;
  }).join('');
  bindAttachmentRows(taskId, attachments);
  hydrateAttachmentPreviews(taskId, attachments);
}

async function hydrateAttachmentPreviews(taskId, attachments) {
  const images = attachments.filter((attachment) => attachment.mime_type?.startsWith('image/'));
  await Promise.all(images.map(async (attachment) => {
    try {
      const access = await window.api.getAttachmentAccess(state.currentBoardId, taskId, attachment.id, true);
      if (currentDetailTaskId !== taskId) return;
      const preview = document.querySelector(`.attachment-row[data-attachment-id="${attachment.id}"] .attachment-preview`);
      if (!preview) return;
      const image = document.createElement('img');
      image.src = access.url;
      image.alt = '';
      preview.replaceChildren(image);
      preview.classList.remove('is-loading');
    } catch {
      const preview = document.querySelector(`.attachment-row[data-attachment-id="${attachment.id}"] .attachment-preview`);
      if (preview) preview.innerHTML = '<i class="fas fa-file-image"></i>';
    }
  }));
}

async function openAttachment(taskId, attachment, preview = false) {
  try {
    const access = await window.api.getAttachmentAccess(
      state.currentBoardId,
      taskId,
      attachment.id,
      preview
    );
    const anchor = document.createElement('a');
    anchor.href = access.url;
    anchor.target = attachment.kind === 'external_link' || preview ? '_blank' : '_self';
    anchor.rel = 'noopener noreferrer';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } catch (error) {
    showToast(error.message || 'No se pudo abrir el adjunto', 'error');
  }
}

let cardAttachmentReturnFocus = null;
let attachmentViewerTaskId = null;
let attachmentViewerAttachment = null;

function isPreviewableAttachment(attachment) {
  return attachment.kind === 'file'
    && (attachment.mime_type?.startsWith('image/') || attachment.mime_type === 'application/pdf');
}

function closeCardAttachmentsModal() {
  document.getElementById('modal-card-attachments').classList.add('hidden');
  document.getElementById('card-attachments-list').replaceChildren();
  cardAttachmentReturnFocus?.focus();
}

function closeAttachmentViewer() {
  document.getElementById('modal-attachment-viewer').classList.add('hidden');
  document.getElementById('attachment-viewer-content').replaceChildren();
  attachmentViewerTaskId = null;
  attachmentViewerAttachment = null;
  cardAttachmentReturnFocus?.focus();
}

async function openAttachmentViewer(taskId, attachment) {
  const content = document.getElementById('attachment-viewer-content');
  const title = document.getElementById('attachment-viewer-title');
  content.textContent = 'Cargando previsualización…';
  title.textContent = attachment.display_name;
  document.getElementById('modal-attachment-viewer').classList.remove('hidden');
  document.getElementById('modal-attachment-viewer-close').focus();
  try {
    const access = await window.api.getAttachmentAccess(state.currentBoardId, taskId, attachment.id, true);
    if (attachmentViewerTaskId !== taskId || attachmentViewerAttachment?.id !== attachment.id) return;
    const preview = attachment.mime_type?.startsWith('image/')
      ? document.createElement('img')
      : document.createElement('iframe');
    preview.src = access.url;
    if (preview.tagName === 'IMG') preview.alt = attachment.display_name;
    else preview.title = `Previsualización de ${attachment.display_name}`;
    content.replaceChildren(preview);
  } catch (error) {
    closeAttachmentViewer();
    showToast(error.message || 'No se pudo abrir la previsualización.', 'error');
  }
}

async function openCardAttachment(taskId, attachment) {
  if (attachment.kind === 'external_link' || !isPreviewableAttachment(attachment)) {
    await openAttachment(taskId, attachment, attachment.kind === 'external_link');
    return;
  }
  attachmentViewerTaskId = taskId;
  attachmentViewerAttachment = attachment;
  await openAttachmentViewer(taskId, attachment);
}

function renderCardAttachmentChoices(taskId, attachments) {
  const task = state.tasks.find((candidate) => candidate.id === taskId);
  const description = document.getElementById('card-attachments-description');
  const list = document.getElementById('card-attachments-list');
  document.getElementById('card-attachments-title').innerHTML = '<i class="fas fa-paperclip" aria-hidden="true"></i> Adjuntos';
  description.textContent = `${task?.name || 'Tarjeta'} tiene ${attachments.length} adjuntos. Elige uno para abrirlo.`;
  list.innerHTML = attachments.map((attachment) => {
    const metadata = [
      attachment.kind === 'file' ? formatAttachmentSize(attachment.size_bytes) : 'Enlace externo',
      formatDate(attachment.created_at)
    ].filter(Boolean).join(' · ');
    return `<button class="card-attachment-choice" type="button" data-attachment-id="${attachment.id}">
      <i class="fas ${attachmentIcon(attachment)}" aria-hidden="true"></i>
      <span><strong>${escapeHtml(attachment.display_name)}</strong><small>${escapeHtml(metadata)}</small></span>
      <i class="fas fa-chevron-right" aria-hidden="true"></i>
    </button>`;
  }).join('');
  list.onclick = async (event) => {
    const button = event.target.closest('[data-attachment-id]');
    if (!button) return;
    const attachment = attachments.find((candidate) => candidate.id === Number(button.dataset.attachmentId));
    if (!attachment) return;
    document.getElementById('modal-card-attachments').classList.add('hidden');
    await openCardAttachment(taskId, attachment);
  };
}

async function openCardAttachments(taskId, trigger) {
  cardAttachmentReturnFocus = trigger || null;
  try {
    const attachments = await window.api.getAttachments(state.currentBoardId, taskId);
    const task = state.tasks.find((candidate) => candidate.id === taskId);
    if (task) task.attachmentCount = attachments.length;
    if (attachments.length === 0) {
      showToast('Esta tarjeta no tiene archivos adjuntos.', 'info');
      return;
    }
    if (attachments.length === 1) {
      await openCardAttachment(taskId, attachments[0]);
      return;
    }
    renderCardAttachmentChoices(taskId, attachments);
    document.getElementById('modal-card-attachments').classList.remove('hidden');
    document.querySelector('#card-attachments-list button')?.focus();
  } catch (error) {
    showToast(error.message || 'No se pudieron cargar los adjuntos.', 'error');
  }
}

function bindAttachmentRows(taskId, attachments) {
  const container = document.getElementById('detail-attachments-list');
  if (!container) return;
  container.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-action]');
    const row = button?.closest('.attachment-row');
    if (!button || !row) return;
    const attachment = attachments.find((candidate) => candidate.id === Number(row.dataset.attachmentId));
    if (!attachment) return;
    if (button.dataset.action === 'open') {
      await openAttachment(taskId, attachment, attachment.kind === 'external_link' || attachment.mime_type?.startsWith('image/') || attachment.mime_type === 'application/pdf');
      return;
    }
    if (button.dataset.action === 'rename') {
      const displayName = window.prompt('Nuevo nombre del adjunto:', attachment.display_name)?.trim();
      if (!displayName || displayName === attachment.display_name) return;
      try {
        await window.api.renameAttachment(state.currentBoardId, taskId, attachment.id, displayName);
        await loadDetailAttachments(taskId);
        showToast('Adjunto renombrado', 'success');
      } catch (error) {
        showToast(error.message || 'No se pudo renombrar el adjunto', 'error');
      }
      return;
    }
    if (button.dataset.action === 'cover') {
      const task = state.tasks.find((candidate) => candidate.id === taskId);
      const nextAttachmentId = task?.coverAttachmentId === attachment.id ? null : attachment.id;
      try {
        const cover = await window.api.setAttachmentCover(
          state.currentBoardId,
          taskId,
          nextAttachmentId
        );
        if (task) {
          task.coverAttachmentId = cover.cover_attachment_id ? Number(cover.cover_attachment_id) : null;
          task.coverUrl = cover.cover_url || null;
          task.coverColor = safeColor(cover.cover_color, null);
        }
        refreshCurrentView();
        openTaskDetailModal(taskId);
        showToast(nextAttachmentId ? 'Portada actualizada' : 'Portada eliminada', 'success');
      } catch (error) {
        showToast(error.message || 'No se pudo actualizar la portada', 'error');
      }
      return;
    }
    if (button.dataset.action === 'delete') {
      if (!await showConfirmModal('¿Eliminar este adjunto?')) return;
      try {
        await window.api.deleteAttachment(state.currentBoardId, taskId, attachment.id);
        await loadDetailAttachments(taskId);
        showToast('Adjunto eliminado', 'success');
      } catch (error) {
        showToast(error.message || 'No se pudo eliminar el adjunto', 'error');
      }
    }
  });
}

function renderAttachmentUpload(uploadId, file) {
  const container = document.getElementById('attachment-upload-list');
  if (!container) return null;
  const row = document.createElement('div');
  row.className = 'attachment-upload-row';
  row.dataset.uploadId = uploadId;
  row.innerHTML = `<div><strong>${escapeHtml(file.name)}</strong><span>Preparando carga…</span></div>
    <progress max="100" value="0" aria-label="Progreso de ${escapeAttribute(file.name)}"></progress>
    <button type="button" title="Cancelar" aria-label="Cancelar carga"><i class="fas fa-times"></i></button>`;
  container.appendChild(row);
  return row;
}

async function uploadAttachmentFiles(taskId, files) {
  for (const file of files) {
    const uploadId = crypto.randomUUID();
    const controller = new AbortController();
    activeAttachmentUploads.set(uploadId, controller);
    const row = renderAttachmentUpload(uploadId, file);
    row?.querySelector('button').addEventListener('click', () => controller.abort());
    try {
      await window.api.uploadAttachment(state.currentBoardId, taskId, file, {
        signal: controller.signal,
        onProgress: (progress) => {
          const currentRow = document.querySelector(`[data-upload-id="${uploadId}"]`);
          if (!currentRow) return;
          currentRow.querySelector('progress').value = progress;
          currentRow.querySelector('span').textContent = `Subiendo… ${progress}%`;
        }
      });
      row?.remove();
      await loadDetailAttachments(taskId);
      showToast(`${file.name} se adjuntó correctamente`, 'success');
    } catch (error) {
      if (error.name === 'AbortError') {
        row?.remove();
        showToast('Carga cancelada', 'warning');
      } else if (row) {
        row.classList.add('has-error');
        row.querySelector('span').textContent = error.message || 'No se pudo subir';
        row.querySelector('button').remove();
      }
    } finally {
      activeAttachmentUploads.delete(uploadId);
    }
  }
}

function bindAttachmentInputs(taskId) {
  const dropzone = document.getElementById('attachment-dropzone');
  const input = document.getElementById('attachment-file-input');
  const linkForm = document.getElementById('attachment-link-form');
  if (dropzone && input) {
    const selectFiles = () => input.click();
    dropzone.addEventListener('click', selectFiles);
    dropzone.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        selectFiles();
      }
    });
    input.addEventListener('change', () => {
      uploadAttachmentFiles(taskId, [...input.files]);
      input.value = '';
    });
    ['dragenter', 'dragover'].forEach((type) => dropzone.addEventListener(type, (event) => {
      event.preventDefault();
      dropzone.classList.add('is-dragging');
    }));
    ['dragleave', 'drop'].forEach((type) => dropzone.addEventListener(type, (event) => {
      event.preventDefault();
      dropzone.classList.remove('is-dragging');
    }));
    dropzone.addEventListener('drop', (event) => uploadAttachmentFiles(taskId, [...event.dataTransfer.files]));
  }
  linkForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const displayName = document.getElementById('attachment-link-name').value.trim();
    const url = document.getElementById('attachment-link-url').value.trim();
    try {
      await window.api.createAttachmentLink(state.currentBoardId, taskId, { display_name: displayName, url });
      linkForm.reset();
      await loadDetailAttachments(taskId);
      showToast('Enlace adjuntado', 'success');
    } catch (error) {
      showToast(error.message || 'No se pudo adjuntar el enlace', 'error');
    }
  });
}

async function loadDetailAttachments(taskId) {
  const container = document.getElementById('detail-attachments-list');
  bindAttachmentInputs(taskId);
  try {
    const attachments = await window.api.getAttachments(state.currentBoardId, taskId);
    if (currentDetailTaskId !== taskId) return;
    const task = state.tasks.find((candidate) => candidate.id === taskId);
    if (task && task.attachmentCount !== attachments.length) {
      task.attachmentCount = attachments.length;
      refreshCurrentView();
    }
    renderDetailAttachments(taskId, attachments);
  } catch (error) {
    if (container && currentDetailTaskId === taskId) {
      container.innerHTML = '<p class="checklist-error">No se pudieron cargar los adjuntos.</p>';
    }
    console.error(error);
  }
}

function updateTaskChecklistProgress(taskId, checklists) {
  const task = state.tasks.find((candidate) => candidate.id === taskId);
  if (!task) return;
  const items = checklists.flatMap((checklist) => checklist.items || []);
  task.checklistTotal = items.length;
  task.checklistCompleted = items.filter((item) => item.is_completed).length;
  refreshCurrentView();
}

function checklistMemberOptions(selectedMemberId) {
  return [
    '<option value="">Sin responsable</option>',
    ...state.members.map((member) => (
      `<option value="${member.user_id}" ${member.user_id === selectedMemberId ? 'selected' : ''}>${escapeHtml(member.name)}</option>`
    ))
  ].join('');
}

function renderDetailChecklists(taskId, checklists) {
  const container = document.getElementById('detail-checklists-list');
  if (!container || currentDetailTaskId !== taskId) return;
  const canWrite = canWriteCurrentBoard();
  if (checklists.length === 0) {
    container.innerHTML = '<p class="detail-notes-empty">No hay checklists todavía.</p>';
  } else {
    container.innerHTML = checklists.map((checklist, checklistIndex) => {
      const items = checklist.items || [];
      const completed = items.filter((item) => item.is_completed).length;
      const percentage = items.length ? Math.round((completed / items.length) * 100) : 0;
      const itemsHtml = items.length
        ? items.map((item, itemIndex) => `
          <div class="checklist-item ${item.is_completed ? 'is-complete' : ''}" data-item-id="${item.id}">
            <input class="checklist-item-toggle" type="checkbox" ${item.is_completed ? 'checked' : ''} ${canWrite ? '' : 'disabled'} aria-label="${item.is_completed ? 'Reabrir' : 'Completar'} ${escapeAttribute(item.title)}">
            <div class="checklist-item-main">
              ${canWrite
                ? `<input class="checklist-item-title" value="${escapeAttribute(item.title)}" maxlength="255" aria-label="Título del elemento">`
                : `<span class="checklist-item-title-text">${escapeHtml(item.title)}</span>`}
              <div class="checklist-item-fields">
                ${canWrite
                  ? `<label><span class="sr-only">Responsable</span><select class="checklist-item-assignee form-select">${checklistMemberOptions(item.assignee_id)}</select></label>
                     <label><span class="sr-only">Vencimiento</span><input class="checklist-item-due form-input" type="datetime-local" value="${escapeAttribute(toLocalDateTimeInput(item.due_at))}"></label>`
                  : `${item.assignee_name ? `<span><i class="far fa-user"></i> ${escapeHtml(item.assignee_name)}</span>` : ''}
                     ${item.due_at ? `<span><i class="far fa-clock"></i> ${formatDate(item.due_at)}</span>` : ''}`}
              </div>
            </div>
            ${canWrite ? `<div class="checklist-row-actions">
              <button type="button" data-action="item-up" title="Subir" aria-label="Subir elemento" ${itemIndex === 0 ? 'disabled' : ''}><i class="fas fa-chevron-up"></i></button>
              <button type="button" data-action="item-down" title="Bajar" aria-label="Bajar elemento" ${itemIndex === items.length - 1 ? 'disabled' : ''}><i class="fas fa-chevron-down"></i></button>
              <button type="button" data-action="item-convert" title="Convertir en tarjeta" aria-label="Convertir elemento en tarjeta"><i class="far fa-clone"></i></button>
              <button type="button" data-action="item-delete" title="Eliminar" aria-label="Eliminar elemento"><i class="fas fa-trash-alt"></i></button>
            </div>` : ''}
          </div>`).join('')
        : '<p class="checklist-empty">Este checklist no tiene elementos.</p>';

      return `<article class="checklist-card" data-checklist-id="${checklist.id}">
        <div class="checklist-card-header">
          ${canWrite
            ? `<input class="checklist-title-input" value="${escapeAttribute(checklist.title)}" maxlength="255" aria-label="Título del checklist">`
            : `<h4>${escapeHtml(checklist.title)}</h4>`}
          ${canWrite ? `<div class="checklist-row-actions">
            <button type="button" data-action="checklist-up" title="Subir" aria-label="Subir checklist" ${checklistIndex === 0 ? 'disabled' : ''}><i class="fas fa-chevron-up"></i></button>
            <button type="button" data-action="checklist-down" title="Bajar" aria-label="Bajar checklist" ${checklistIndex === checklists.length - 1 ? 'disabled' : ''}><i class="fas fa-chevron-down"></i></button>
            <button type="button" data-action="checklist-delete" title="Eliminar checklist" aria-label="Eliminar checklist"><i class="fas fa-trash-alt"></i></button>
          </div>` : ''}
        </div>
        <div class="checklist-progress-row">
          <span>${completed}/${items.length}</span>
          <div class="checklist-progress-track"><span style="width:${percentage}%"></span></div>
          <span>${percentage}%</span>
        </div>
        <div class="checklist-items">${itemsHtml}</div>
        ${canWrite ? `<form class="checklist-item-add-form">
          <label class="sr-only" for="checklist-new-item-${checklist.id}">Nuevo elemento</label>
          <input id="checklist-new-item-${checklist.id}" class="form-input" maxlength="255" placeholder="Agregar elemento…" required>
          <button class="btn btn-ghost btn-sm" type="submit"><i class="fas fa-plus"></i> Agregar</button>
        </form>` : ''}
      </article>`;
    }).join('');
  }

  bindChecklistControls(taskId, checklists);
}

async function loadDetailChecklists(taskId) {
  const container = document.getElementById('detail-checklists-list');
  try {
    const checklists = await window.api.getChecklists(state.currentBoardId, taskId);
    if (currentDetailTaskId !== taskId) return;
    updateTaskChecklistProgress(taskId, checklists);
    renderDetailChecklists(taskId, checklists);
  } catch (error) {
    console.error(error);
    if (container && currentDetailTaskId === taskId) {
      container.innerHTML = '<p class="checklist-error">No se pudieron cargar los checklists.</p>';
    }
  }
}

async function runChecklistMutation(taskId, operation, successMessage, reloadBoard = false) {
  try {
    await operation();
    if (reloadBoard) {
      await loadState();
      refreshCurrentView();
    }
    await loadDetailChecklists(taskId);
    showToast(successMessage, 'success');
  } catch (error) {
    console.error(error);
    showToast(error.message || 'No se pudo actualizar el checklist', 'error');
  }
}

function bindChecklistControls(taskId, checklists) {
  const section = document.querySelector('.detail-checklists-section');
  const container = document.getElementById('detail-checklists-list');
  const createForm = document.getElementById('detail-checklist-form');
  if (!section || !container) return;

  if (createForm) {
    createForm.onsubmit = async (event) => {
      event.preventDefault();
      const input = createForm.querySelector('input');
      const title = input.value.trim();
      if (!title) return;
      await runChecklistMutation(
        taskId,
        () => window.api.createChecklist(state.currentBoardId, taskId, title),
        'Checklist agregado'
      );
    };
  }

  container.onchange = async (event) => {
    const checklistCard = event.target.closest('.checklist-card');
    if (!checklistCard) return;
    const checklistId = Number(checklistCard.dataset.checklistId);
    const itemRow = event.target.closest('.checklist-item');
    const itemId = Number(itemRow?.dataset.itemId);
    let operation;
    let message = 'Checklist actualizado';
    if (event.target.matches('.checklist-title-input')) {
      const title = event.target.value.trim();
      if (!title) return loadDetailChecklists(taskId);
      operation = () => window.api.updateChecklist(state.currentBoardId, taskId, checklistId, title);
    } else if (event.target.matches('.checklist-item-toggle')) {
      operation = () => window.api.updateChecklistItem(
        state.currentBoardId, taskId, checklistId, itemId, { is_completed: event.target.checked }
      );
      message = event.target.checked ? 'Elemento completado' : 'Elemento reabierto';
    } else if (event.target.matches('.checklist-item-title')) {
      const title = event.target.value.trim();
      if (!title) return loadDetailChecklists(taskId);
      operation = () => window.api.updateChecklistItem(
        state.currentBoardId, taskId, checklistId, itemId, { title }
      );
    } else if (event.target.matches('.checklist-item-assignee')) {
      operation = () => window.api.updateChecklistItem(
        state.currentBoardId,
        taskId,
        checklistId,
        itemId,
        { assignee_id: event.target.value ? Number(event.target.value) : null }
      );
    } else if (event.target.matches('.checklist-item-due')) {
      operation = () => window.api.updateChecklistItem(
        state.currentBoardId,
        taskId,
        checklistId,
        itemId,
        { due_at: toUtcDateTime(event.target.value) }
      );
    }
    if (operation) await runChecklistMutation(taskId, operation, message);
  };

  container.onsubmit = async (event) => {
    const form = event.target.closest('.checklist-item-add-form');
    if (!form) return;
    event.preventDefault();
    const checklistId = Number(form.closest('.checklist-card').dataset.checklistId);
    const title = form.querySelector('input').value.trim();
    if (!title) return;
    await runChecklistMutation(
      taskId,
      () => window.api.createChecklistItem(state.currentBoardId, taskId, checklistId, { title }),
      'Elemento agregado'
    );
  };

  container.onclick = async (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button || button.disabled) return;
    const checklistCard = button.closest('.checklist-card');
    const checklistId = Number(checklistCard.dataset.checklistId);
    const checklistIndex = checklists.findIndex((checklist) => checklist.id === checklistId);
    const itemRow = button.closest('.checklist-item');
    const itemId = Number(itemRow?.dataset.itemId);
    const checklist = checklists[checklistIndex];
    const itemIndex = checklist?.items.findIndex((item) => item.id === itemId);
    const action = button.dataset.action;

    if (action === 'checklist-delete') {
      if (!await showConfirmModal('¿Eliminar este checklist y todos sus elementos?')) return;
      return runChecklistMutation(
        taskId,
        () => window.api.deleteChecklist(state.currentBoardId, taskId, checklistId),
        'Checklist eliminado'
      );
    }
    if (action === 'checklist-up' || action === 'checklist-down') {
      const target = checklistIndex + (action === 'checklist-up' ? -1 : 1);
      return runChecklistMutation(
        taskId,
        () => window.api.reorderChecklist(state.currentBoardId, taskId, checklistId, target),
        'Checklist reordenado'
      );
    }
    if (action === 'item-delete') {
      if (!await showConfirmModal('¿Eliminar este elemento?')) return;
      return runChecklistMutation(
        taskId,
        () => window.api.deleteChecklistItem(state.currentBoardId, taskId, checklistId, itemId),
        'Elemento eliminado'
      );
    }
    if (action === 'item-up' || action === 'item-down') {
      const target = itemIndex + (action === 'item-up' ? -1 : 1);
      return runChecklistMutation(
        taskId,
        () => window.api.reorderChecklistItem(state.currentBoardId, taskId, checklistId, itemId, target),
        'Elemento reordenado'
      );
    }
    if (action === 'item-convert') {
      if (!await showConfirmModal('¿Convertir este elemento en una tarjeta de la misma columna?')) return;
      return runChecklistMutation(
        taskId,
        () => window.api.convertChecklistItem(state.currentBoardId, taskId, checklistId, itemId),
        'Elemento convertido en tarjeta',
        true
      );
    }
  };
}

function renderMentionPicker(selectedUserIds) {
  if (state.members.length === 0) return '';
  const selected = new Set(selectedUserIds.map(Number));
  return `<div class="comment-mention-picker" role="group" aria-label="Mencionar miembros">
    ${state.members.map((member) => `
      <button type="button" class="comment-mention-option ${selected.has(member.user_id) ? 'is-selected' : ''}"
        data-user-id="${member.user_id}" data-user-name="${escapeAttribute(member.name)}"
        aria-pressed="${selected.has(member.user_id)}" title="Mencionar a ${escapeAttribute(member.name)}">
        @${escapeHtml(member.name)}
      </button>`).join('')}
  </div>`;
}

function renderTimelineAvatar(entry) {
  const avatarUrl = getSafeAvatarUrl(entry.actor_avatar_url);
  const actorName = entry.actor_name || 'Usuario eliminado';
  return avatarUrl
    ? `<img class="timeline-avatar" src="${escapeAttribute(avatarUrl)}" alt="" referrerpolicy="no-referrer">`
    : `<span class="timeline-avatar">${escapeHtml(getMemberInitials(actorName))}</span>`;
}

function formatTimelineDate(value) {
  return new Intl.DateTimeFormat('es', {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(new Date(value));
}

function escapeRegularExpression(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function renderCommentContent(entry) {
  let content = escapeHtml(entry.content);
  for (const mention of entry.mentions || []) {
    const visibleMention = `@${escapeHtml(mention.name)}`;
    content = content.replace(
      new RegExp(escapeRegularExpression(visibleMention), 'g'),
      `<span class="comment-mention">${visibleMention}</span>`
    );
  }
  return content;
}

function activityMessage(action) {
  const messages = {
    'card.created': 'creó la tarjeta',
    'card.updated': 'actualizó la tarjeta',
    'card.completed': 'marcó la tarjeta como completada',
    'card.reopened': 'reabrió la tarjeta',
    'card.members_changed': 'actualizó los responsables',
    'card.labels_changed': 'actualizó las etiquetas',
    'card.archived': 'archivó la tarjeta',
    'card.restored': 'restauró la tarjeta',
    'card.deleted': 'eliminó definitivamente una tarjeta',
    'column.deleted': 'eliminó una columna conservando sus tarjetas',
    'card.copied': 'copió la tarjeta',
    'card.moved': 'movió la tarjeta a otra lista',
    'card.moved_in': 'movió la tarjeta a este tablero',
    'card.moved_out': 'movió la tarjeta fuera de este tablero',
    'card.cover_changed': 'actualizó la portada de la tarjeta',
    'card.cover_removed': 'quitó la portada de la tarjeta',
    'card.location_changed': 'actualizó la ubicación de la tarjeta',
    'card.location_removed': 'quitó la ubicación de la tarjeta',
    'card.custom_fields_updated': 'actualizó los campos personalizados',
    'card.project_planning_updated': 'actualizó la planificación y el entregable',
    'card.dependencies_updated': 'actualizó las dependencias de la tarjeta',
    'card.resources_updated': 'actualizó los recursos de la tarjeta',
    'card.financial_updated': 'actualizó los costos de la tarjeta',
    'sprint.financial_updated': 'actualizó el resumen financiero de un sprint',
    'resource.created': 'creó un recurso del proyecto',
    'resource.updated': 'actualizó un recurso del proyecto',
    'resource.deleted': 'eliminó un recurso del proyecto',
    'checklist.created': 'agregó un checklist',
    'checklist.updated': 'actualizó un checklist',
    'checklist.deleted': 'eliminó un checklist',
    'checklist.reordered': 'reordenó los checklists',
    'checklist.item_created': 'agregó un elemento de checklist',
    'checklist.item_updated': 'actualizó un elemento de checklist',
    'checklist.item_completed': 'completó un elemento de checklist',
    'checklist.item_reopened': 'reabrió un elemento de checklist',
    'checklist.item_deleted': 'eliminó un elemento de checklist',
    'checklist.item_reordered': 'reordenó un elemento de checklist',
    'checklist.item_converted': 'convirtió un elemento en tarjeta',
    'attachment.created': 'adjuntó un archivo',
    'attachment.link_created': 'adjuntó un enlace',
    'attachment.deleted': 'eliminó un adjunto',
    'comment.deleted': 'eliminó un comentario'
  };
  return messages[action] || 'realizó una actualización';
}

function renderTimelineEntry(entry) {
  const actorName = entry.actor_name || 'Usuario eliminado';
  if (entry.entry_type === 'activity') {
    return `<article class="timeline-entry timeline-activity">
      ${renderTimelineAvatar(entry)}
      <div class="timeline-entry-body">
        <p><strong>${escapeHtml(actorName)}</strong> ${escapeHtml(activityMessage(entry.action))}</p>
        <time datetime="${escapeAttribute(entry.created_at)}">${escapeHtml(formatTimelineDate(entry.created_at))}</time>
      </div>
    </article>`;
  }

  const currentUserId = state.members.find((member) => member.is_current_user)?.user_id;
  const board = state.boards.find((candidate) => candidate.id === state.currentBoardId);
  const canEdit = currentUserId === entry.actor_id && canWriteCurrentBoard();
  const canDelete = canWriteCurrentBoard()
    && (canEdit || ['owner', 'admin'].includes(board?.role));
  const wasEdited = new Date(entry.updated_at).getTime() > new Date(entry.created_at).getTime() + 1000;
  const mentionedIds = (entry.mentions || []).map((mention) => mention.user_id);
  const sourceAttribution = entry.source_author_name
    ? `<p class="timeline-comment-source">Importado de <strong>${escapeHtml(entry.source_author_name)}</strong>${entry.source_created_at
      ? ` · fecha original ${escapeHtml(formatTimelineDate(entry.source_created_at))}`
      : ''}</p>`
    : '';
  return `<article class="timeline-entry timeline-comment" data-comment-id="${entry.entry_id}">
    ${renderTimelineAvatar(entry)}
    <div class="timeline-entry-body">
      <div class="timeline-comment-header">
        <span><strong>${escapeHtml(actorName)}</strong>${wasEdited ? ' <small>(editado)</small>' : ''}</span>
        <time datetime="${escapeAttribute(entry.created_at)}">${escapeHtml(formatTimelineDate(entry.created_at))}</time>
      </div>
      <div class="timeline-comment-view">
        <p class="timeline-comment-content">${renderCommentContent(entry)}</p>
        ${sourceAttribution}
        ${(canEdit || canDelete) ? `<div class="timeline-comment-actions">
          ${canEdit ? '<button type="button" data-comment-action="edit">Editar</button>' : ''}
          ${canDelete ? '<button type="button" data-comment-action="delete">Eliminar</button>' : ''}
        </div>` : ''}
      </div>
      ${canEdit ? `<form class="comment-edit-form hidden">
        <label class="sr-only" for="comment-edit-${entry.entry_id}">Editar comentario</label>
        <textarea id="comment-edit-${entry.entry_id}" class="form-textarea" maxlength="10000" rows="3" required>${escapeHtml(entry.content)}</textarea>
        ${renderMentionPicker(mentionedIds)}
        <div class="comment-form-actions">
          <button class="btn btn-ghost btn-sm" type="button" data-comment-action="cancel">Cancelar</button>
          <button class="btn btn-accent btn-sm" type="submit">Guardar</button>
        </div>
      </form>` : ''}
    </div>
  </article>`;
}

function updateTaskCommentCount(taskId, delta) {
  const task = state.tasks.find((candidate) => candidate.id === taskId);
  if (!task) return;
  task.commentCount = Math.max(0, task.commentCount + delta);
  refreshCurrentView();
}

function renderCardTimeline(taskId) {
  const container = document.getElementById('detail-timeline-list');
  const moreButton = document.getElementById('detail-timeline-more');
  if (!container || currentDetailTaskId !== taskId) return;
  container.innerHTML = currentTimeline.items.length
    ? currentTimeline.items.map(renderTimelineEntry).join('')
    : '<p class="detail-notes-empty">Todavía no hay comentarios ni actividad.</p>';
  moreButton.classList.toggle('hidden', !currentTimeline.pagination?.has_more);
  bindTimelineControls(taskId);
}

async function loadCardTimeline(taskId, { append = false } = {}) {
  const offset = append ? currentTimeline.items.length : 0;
  const container = document.getElementById('detail-timeline-list');
  try {
    const result = await window.api.getCardTimeline(state.currentBoardId, taskId, 25, offset);
    if (currentDetailTaskId !== taskId) return;
    currentTimeline = {
      taskId,
      items: append ? [...currentTimeline.items, ...result.items] : result.items,
      pagination: result.pagination
    };
    renderCardTimeline(taskId);
  } catch (error) {
    console.error(error);
    if (container && currentDetailTaskId === taskId) {
      container.innerHTML = '<p class="checklist-error">No se pudo cargar la actividad.</p>';
    }
    bindTimelineControls(taskId);
  }
}

function selectedMentionIds(form) {
  return [...form.querySelectorAll('.comment-mention-option.is-selected')]
    .map((button) => Number(button.dataset.userId));
}

function toggleMention(button, form) {
  const isSelected = button.classList.toggle('is-selected');
  button.setAttribute('aria-pressed', String(isSelected));
  if (!isSelected) return;
  const textarea = form.querySelector('textarea');
  const marker = `@${button.dataset.userName}`;
  if (!textarea.value.includes(marker)) {
    textarea.value = `${textarea.value.trimEnd()}${textarea.value.trim() ? ' ' : ''}${marker} `;
  }
  textarea.focus();
}

async function runCommentMutation(taskId, operation, successMessage, countDelta = 0) {
  try {
    await operation();
    if (countDelta) updateTaskCommentCount(taskId, countDelta);
    await loadCardTimeline(taskId);
    showToast(successMessage, 'success');
    return true;
  } catch (error) {
    console.error(error);
    showToast(error.message || 'No se pudo actualizar el comentario', 'error');
    return false;
  }
}

function bindTimelineControls(taskId) {
  const section = document.querySelector('.detail-timeline-section');
  const createForm = document.getElementById('detail-comment-form');
  const timeline = document.getElementById('detail-timeline-list');
  const moreButton = document.getElementById('detail-timeline-more');
  if (!section || !timeline || !moreButton) return;

  section.onclick = async (event) => {
    const mentionButton = event.target.closest('.comment-mention-option');
    if (mentionButton) {
      toggleMention(mentionButton, mentionButton.closest('form'));
      return;
    }
    const actionButton = event.target.closest('[data-comment-action]');
    if (!actionButton) return;
    const comment = actionButton.closest('.timeline-comment');
    const action = actionButton.dataset.commentAction;
    if (action === 'edit') {
      comment.querySelector('.timeline-comment-view').classList.add('hidden');
      comment.querySelector('.comment-edit-form').classList.remove('hidden');
      comment.querySelector('textarea').focus();
      return;
    }
    if (action === 'cancel') {
      comment.querySelector('.timeline-comment-view').classList.remove('hidden');
      comment.querySelector('.comment-edit-form').classList.add('hidden');
      return;
    }
    if (action === 'delete') {
      if (!await showConfirmModal('¿Eliminar este comentario?')) return;
      const commentId = Number(comment.dataset.commentId);
      await runCommentMutation(
        taskId,
        () => window.api.deleteComment(state.currentBoardId, taskId, commentId),
        'Comentario eliminado',
        -1
      );
    }
  };

  if (createForm) {
    createForm.onsubmit = async (event) => {
      event.preventDefault();
      const content = createForm.querySelector('textarea').value.trim();
      if (!content) return;
      const created = await runCommentMutation(
        taskId,
        () => window.api.createComment(state.currentBoardId, taskId, {
          content,
          mentioned_user_ids: selectedMentionIds(createForm)
        }),
        'Comentario publicado',
        1
      );
      if (created) {
        createForm.reset();
        createForm.querySelectorAll('.comment-mention-option').forEach((button) => {
          button.classList.remove('is-selected');
          button.setAttribute('aria-pressed', 'false');
        });
      }
    };
  }

  timeline.onsubmit = async (event) => {
    const form = event.target.closest('.comment-edit-form');
    if (!form) return;
    event.preventDefault();
    const commentId = Number(form.closest('.timeline-comment').dataset.commentId);
    const content = form.querySelector('textarea').value.trim();
    if (!content) return;
    await runCommentMutation(
      taskId,
      () => window.api.updateComment(state.currentBoardId, taskId, commentId, {
        content,
        mentioned_user_ids: selectedMentionIds(form)
      }),
      'Comentario actualizado'
    );
  };

  moreButton.onclick = () => loadCardTimeline(taskId, { append: true });
}

// ---- EDIT TASK MODAL ----
let currentEditTaskId = null;

function openEditTaskModal(taskId) {
  const task = state.tasks.find(t => t.id === taskId);
  if (!task) return;
  currentEditTaskId = taskId;

  // Close other modals
  closeTaskDetailModal();
  closeContextMenu();

  // Populate dynamic select for estados
  const estadoSelect = document.getElementById('edit-estado');
  replaceSelectOptions(
    estadoSelect,
    '— Seleccionar estado —',
    state.columns.map(column => ({ value: column.label, label: column.label }))
  );

  document.getElementById('edit-task-id').value = taskId;
  document.getElementById('edit-name').value = task.name;
  document.getElementById('edit-materia').value = task.materia;
  document.getElementById('edit-estado').value = task.estado;
  document.getElementById('edit-priority').value = task.priority;
  document.getElementById('edit-description').value = task.description || '';
  document.getElementById('edit-cover-color').value = task.coverColor || '';
  resetCoverDraft('edit', task);
  document.getElementById('edit-start-at').value = toLocalDateTimeInput(task.startAt);
  document.getElementById('edit-due-at').value = toLocalDateTimeInput(task.dueAt);
  document.getElementById('edit-reminder').value = task.reminderMinutesBefore ?? '';
  document.getElementById('edit-is-completed').checked = task.isCompleted;
  document.querySelectorAll('.task-timezone-help').forEach((element) => {
    element.textContent = `Zona horaria: ${task.timezone || getUserTimezone()}`;
  });
  renderTaskMemberPicker('edit-members', task.members.map((member) => member.user_id));
  renderTaskLabelPicker('edit-labels', task.labels.map((label) => label.id));
  const legacyHelp = document.getElementById('edit-legacy-assignee');
  legacyHelp.textContent = task.legacyAssignee && task.members.length === 0
    ? `Responsable histórico conservado: ${task.legacyAssignee}`
    : '';

  // Clear errors
  document.querySelectorAll('#modal-edit-task .form-error').forEach(el => el.classList.remove('visible'));
  document.querySelectorAll('#modal-edit-task .form-input, #modal-edit-task .form-select').forEach(el => el.classList.remove('error'));

  document.getElementById('modal-edit-task').classList.remove('hidden');
  setTimeout(() => document.getElementById('edit-name').focus(), 100);
}

function closeEditTaskModal() {
  if (editFormSaving) return;
  if (coverDrafts.edit?.previewUrl) URL.revokeObjectURL(coverDrafts.edit.previewUrl);
  coverDrafts.edit = null;
  document.getElementById('modal-edit-task').classList.add('hidden');
  currentEditTaskId = null;
}

async function validateAndSaveEdit() {
  if (editFormSaving) return;
  // Clear errors
  document.querySelectorAll('#modal-edit-task .form-error').forEach(el => el.classList.remove('visible'));
  document.querySelectorAll('#modal-edit-task .form-input, #modal-edit-task .form-select').forEach(el => el.classList.remove('error'));

  let isValid = true;
  const name = document.getElementById('edit-name').value.trim();
  const materia = document.getElementById('edit-materia').value;
  const estado = document.getElementById('edit-estado').value;
  const priority = document.getElementById('edit-priority').value;
  const description = document.getElementById('edit-description').value;
  const coverColor = document.getElementById('edit-cover-color').value;
  const startAt = document.getElementById('edit-start-at').value;
  const dueAt = document.getElementById('edit-due-at').value;
  const reminderValue = document.getElementById('edit-reminder').value;
  const isCompleted = document.getElementById('edit-is-completed').checked;
  const memberIds = getSelectedTaskMemberIds('edit-members');
  const labelIds = getSelectedTaskLabelIds('edit-labels');

  if (!name) { document.getElementById('edit-name').classList.add('error'); document.getElementById('edit-error-name').classList.add('visible'); isValid = false; }
  if (!estado) { document.getElementById('edit-estado').classList.add('error'); document.getElementById('edit-error-estado').classList.add('visible'); isValid = false; }
  if (startAt && dueAt && new Date(startAt) > new Date(dueAt)) {
    showToast('El vencimiento debe ser posterior al inicio', 'error');
    isValid = false;
  }
  if (reminderValue !== '' && !dueAt) {
    showToast('Selecciona un vencimiento para usar un recordatorio', 'error');
    isValid = false;
  }

  if (!isValid || !validCoverSelection('edit')) return;

  editFormSaving = true;
  const saveButton = document.getElementById('modal-edit-save');
  saveButton.disabled = true;
  let cardSaved = false;

  try {
    const currentTask = state.tasks.find((task) => task.id === currentEditTaskId);
    const col = state.columns.find(c => c.label === estado);
    const subj = state.subjects?.find(s => s.name === materia);
    const prio = state.priorities?.find(p => p.name === priority);

    const payload = {
      name,
      description,
      cover_color: coverColor === 'image' ? undefined : coverColor || null,
      start_at: toUtcDateTime(startAt),
      due_at: toUtcDateTime(dueAt),
      timezone: getUserTimezone(),
      reminder_minutes_before: reminderValue === '' ? null : Number(reminderValue),
      is_completed: isCompleted,
      column_id: col ? col.id : state.columns[0].id,
      subject_id: subj?.id || null,
      priority_id: prio?.id || null,
      member_ids: memberIds,
      label_ids: labelIds
    };
    if (currentTask && !haveSameTaskMembers(currentTask.members, memberIds)) {
      payload.assignee = '';
    }

    await window.api.updateTask(state.currentBoardId, currentEditTaskId, payload);
    cardSaved = true;
    await saveCoverDraft('edit', currentEditTaskId);
    await loadState();

    editFormSaving = false;
    closeEditTaskModal();
    refreshCurrentView();
    showToast('✏️ Tarea actualizada', 'success');
  } catch (err) {
    console.error(err);
    showToast(cardSaved ? 'Los datos de la tarjeta se guardaron, pero la portada no. Reintenta guardar la portada.' : err.message || 'Error al actualizar la tarea', 'error');
  } finally {
    editFormSaving = false;
    saveButton.disabled = false;
  }
}

// ---- NOTES MODAL ----
let currentNotesTaskId = null;

function openNotesModal(taskId) {
  const task = state.tasks.find(t => t.id === taskId);
  if (!task) return;
  currentNotesTaskId = taskId;

  // Close other modals/menus
  closeContextMenu();

  document.getElementById('notes-task-id').value = taskId;
  document.getElementById('notes-task-name').textContent = task.name;
  document.getElementById('notes-content').value = task.description || '';

  document.getElementById('modal-notes').classList.remove('hidden');
  setTimeout(() => document.getElementById('notes-content').focus(), 100);
}

function closeNotesModal() {
  document.getElementById('modal-notes').classList.add('hidden');
  currentNotesTaskId = null;
}

async function saveNotes() {
  try {
    const task = state.tasks.find(t => t.id === currentNotesTaskId);
    if (!task) return;

    const description = document.getElementById('notes-content').value;
    await updateTask(currentNotesTaskId, 'description', description);
    closeNotesModal();
  } catch (err) {
    console.error(err);
    showToast('Error al guardar la descripción', 'error');
  }
}

// ---- CONTEXT MENU (right-click) ----
let contextMenuTaskId = null;

function showContextMenu(e, taskId) {
  e.preventDefault();
  contextMenuTaskId = taskId;

  const menu = document.getElementById('context-menu');
  menu.classList.remove('hidden');

  // Position menu at cursor, clamped to viewport
  const menuW = 180;
  const menuH = 140;
  let x = e.clientX;
  let y = e.clientY;
  if (x + menuW > window.innerWidth) x = window.innerWidth - menuW - 8;
  if (y + menuH > window.innerHeight) y = window.innerHeight - menuH - 8;

  menu.style.top = y + 'px';
  menu.style.left = x + 'px';
}

function closeContextMenu() {
  document.getElementById('context-menu').classList.add('hidden');
  contextMenuTaskId = null;
}

// ---- CONDITIONAL COLORING ----
function openConditionalModal() {
  document.getElementById('modal-conditional').classList.remove('hidden');
  document.getElementById('toggle-color-rules').checked = state.colorRulesEnabled;
  renderColorRules();
}

function closeConditionalModal() {
  document.getElementById('modal-conditional').classList.add('hidden');
}

function renderColorRules() {
  const list = document.getElementById('color-rules-list');
  if (state.colorRules.length === 0) {
    list.innerHTML = '<p style="color:var(--text-muted);font-size:13px;padding:8px;">No hay reglas configuradas.</p>';
    return;
  }
  list.innerHTML = state.colorRules.map((rule, i) => `
    <div class="color-rule-item">
      <div class="rule-preview" style="background:${safeColor(rule.color, '#555878')};"></div>
      <div class="rule-text">Si <span>${escapeHtml(getFieldLabel(rule.column))}</span> es <span>${escapeHtml(rule.value)}</span> → ${rule.target === 'row' ? 'Fila' : 'Celda'}</div>
      <button class="rule-delete" data-index="${i}" title="Eliminar regla"><i class="fas fa-times"></i></button>
    </div>
  `).join('');

  list.querySelectorAll('.rule-delete').forEach(btn => {
    btn.addEventListener('click', async () => {
      state.colorRules.splice(parseInt(btn.dataset.index), 1);
      renderColorRules();
      refreshCurrentView();
      await persistBoardSettingsOrRestore();
    });
  });
}

function getFieldLabel(field) {
  return { materia: state.subjectLabel, estado: 'Estado', priority: 'Prioridad' }[field] || field;
}

function updateRuleValueOptions() {
  const column = document.getElementById('rule-column').value;
  const valueSelect = document.getElementById('rule-value');
  let values = [];
  if (column === 'materia') {
    values = (state.subjects || []).map(subject => ({ value: subject.name, label: subject.name }));
  } else if (column === 'estado') {
    values = state.columns.map(columnItem => ({ value: columnItem.label, label: columnItem.label }));
  } else if (column === 'priority') {
    values = (state.priorities || []).map(priority => ({ value: priority.name, label: priority.name }));
  }
  replaceSelectOptions(valueSelect, 'Valor...', values);
}

async function addColorRule() {
  const column = document.getElementById('rule-column').value;
  const value = document.getElementById('rule-value').value;
  const target = document.getElementById('rule-target').value;
  const color = document.getElementById('rule-color').value;

  if (!column || !value) {
    showToast('Selecciona columna y valor', 'error');
    return;
  }

  state.colorRules.push({ column, value, target, color });
  renderColorRules();
  refreshCurrentView();
  await persistBoardSettingsOrRestore();

  // Reset form
  document.getElementById('rule-column').value = '';
  document.getElementById('rule-value').innerHTML = '<option value="">Valor...</option>';
  showToast('Regla agregada', 'success');
}

function getConditionalRowStyle(task) {
  if (!state.colorRulesEnabled || state.colorRules.length === 0) return '';
  for (const rule of state.colorRules) {
    if (rule.target === 'row' && task[rule.column] === rule.value) {
      return `background: ${rule.color}22;`;
    }
  }
  return '';
}

function getConditionalCardStyle(task) {
  if (!state.colorRulesEnabled || state.colorRules.length === 0) return '';
  for (const rule of state.colorRules) {
    if (rule.target === 'row' && task[rule.column] === rule.value) {
      return `border-left: 4px solid ${rule.color}; background: ${rule.color}18;`;
    }
  }
  return '';
}

function applyConditionalCellStyles() {
  if (!state.colorRulesEnabled) return;
  state.colorRules.forEach(rule => {
    if (rule.target === 'cell') {
      document.querySelectorAll(`td.cell-colored[data-field="${rule.column}"]`).forEach(td => {
        const taskId = parseInt(td.dataset.id);
        const task = state.tasks.find(t => t.id === taskId);
        if (task && task[rule.column] === rule.value) {
          td.style.boxShadow = `inset 0 0 0 2px ${rule.color}`;
          td.style.background = rule.color + '22';
        }
      });
    }
  });
}

// ---- BACKGROUND CUSTOMIZATION ----
let backgroundSession = null;
const framePreview = document.getElementById('background-preview');
let frameImage;
let dragOrigin;

function frameSize(element) {
  if (!frameImage?.naturalWidth || !element.clientWidth) return null;
  const scale = Math.max(element.clientWidth / frameImage.naturalWidth, element.clientHeight / frameImage.naturalHeight)
    * (state.background.zoom ?? 100) / 100;
  return { width: frameImage.naturalWidth * scale, height: frameImage.naturalHeight * scale };
}

function updateBackgroundFrame() {
  const background = state.background;
  const active = background.type === 'image' && Boolean(background.customImage);
  document.getElementById('bg-framing').hidden = !active;
  framePreview.classList.toggle('is-image', active);
  if (!active) {
    frameImage = null;
    framePreview.style.width = framePreview.style.aspectRatio = framePreview.style.backgroundSize = framePreview.style.backgroundPosition = '';
    return;
  }
  const layer = document.getElementById('bg-layer');
  const ratio = layer.clientWidth / Math.max(1, layer.clientHeight);
  framePreview.style.aspectRatio = String(ratio);
  framePreview.style.width = 'min(100%, ' + Math.round(210 * ratio) + 'px)';
  if (frameImage?.src !== background.customImage) {
    frameImage = new Image();
    frameImage.onload = updateBackgroundFrame;
    frameImage.src = background.customImage;
  }
  for (const element of [layer, framePreview]) {
    const size = frameSize(element);
    element.style.backgroundSize = size ? size.width + 'px ' + size.height + 'px' : 'cover';
    element.style.backgroundPosition = (background.x ?? 50) + '% ' + (background.y ?? 50) + '%';
  }
  const size = frameSize(framePreview);
  for (const axis of ['x', 'y', 'zoom']) {
    const input = document.getElementById('bg-' + axis);
    input.value = background[axis] ?? (axis === 'zoom' ? 100 : 50);
    input.disabled = Boolean(backgroundSession?.busy) || (axis === 'x' && size && size.width <= framePreview.clientWidth + 1) ||
      (axis === 'y' && size && size.height <= framePreview.clientHeight + 1);
  }
  document.getElementById('bg-zoom-value').textContent = (background.zoom ?? 100) + '%';
}

for (const axis of ['x', 'y', 'zoom']) {
  document.getElementById('bg-' + axis).oninput = event => {
    state.background[axis] = Number(event.target.value);
    updateBackgroundFrame();
  };
}
document.getElementById('bg-center').onclick = () => {
  Object.assign(state.background, { x: 50, y: 50, zoom: 100 });
  updateBackgroundFrame();
};
framePreview.onpointerdown = event => {
  if (!event.isPrimary || event.button !== 0 || !backgroundSession || backgroundSession.busy || state.background.type !== 'image') return;
  const size = frameSize(framePreview);
  if (!size) return;
  dragOrigin = { left:event.clientX, top:event.clientY, x:state.background.x ?? 50, y:state.background.y ?? 50,
    overflowX:size.width - framePreview.clientWidth, overflowY:size.height - framePreview.clientHeight };
  framePreview.setPointerCapture(event.pointerId);
};
framePreview.onpointermove = event => {
  if (!dragOrigin || !framePreview.hasPointerCapture(event.pointerId)) return;
  const clamp = value => Math.round(Math.max(0, Math.min(100, value)));
  if (dragOrigin.overflowX > 1) state.background.x = clamp(dragOrigin.x - 100 * (event.clientX - dragOrigin.left) / dragOrigin.overflowX);
  if (dragOrigin.overflowY > 1) state.background.y = clamp(dragOrigin.y - 100 * (event.clientY - dragOrigin.top) / dragOrigin.overflowY);
  updateBackgroundFrame();
};
framePreview.onlostpointercapture = () => { dragOrigin = null; };
new ResizeObserver(() => {
  if (state.background.type === 'image') updateBackgroundFrame();
}).observe(document.getElementById('bg-layer'));

function openBackgroundModal() {
  if (!canWriteCurrentBoard()) return;
  backgroundSession = { boardId: state.currentBoardId, snapshot: { ...state.background }, busy: false };
  document.getElementById('modal-background').classList.remove('hidden');
  renderBgColors();
  renderBgGradients();
  renderBgImagePreview();
  updateBackgroundVisibility();
  document.getElementById('background-status').textContent = '';
  const panel = state.background.type === 'image' ? 'images' : state.background.type === 'gradient' ? 'gradients' : 'colors';
  document.querySelector(`.bg-tab[data-bg-tab="${panel}"]`).click();
}

function closeBackgroundModal(saved = false) {
  if (backgroundSession?.busy) return;
  if (saved !== true && backgroundSession?.boardId === state.currentBoardId) {
    state.background = { ...backgroundSession.snapshot };
    applyBackground();
  }
  backgroundSession = null;
  document.getElementById('modal-background').classList.add('hidden');
}

function updateBackgroundVisibility() {
  const visibility = 100 - state.background.opacity;
  document.getElementById('bg-opacity').value = visibility;
  document.getElementById('opacity-value').textContent = `${visibility}%`;
  applyBackground();
}

function setBackgroundBusy(busy) {
  if (backgroundSession) backgroundSession.busy = busy;
  ['modal-bg-apply', 'modal-bg-close', 'btn-bg-reset', 'bg-file-input', 'bg-opacity'].forEach((id) => { document.getElementById(id).disabled = busy; });
  document.getElementById('modal-background').classList.toggle('is-busy', busy);
  document.getElementById('bg-framing').disabled = busy;
  updateBackgroundFrame();
  document.querySelectorAll('.bg-tab').forEach((button) => { button.disabled = busy; });
}

async function saveBackground() {
  if (!backgroundSession || backgroundSession.busy) return;
  setBackgroundBusy(true);
  document.getElementById('background-status').textContent = 'Guardando fondo…';
  try {
    await window.api.updateSettings(backgroundSession.boardId, {
      background_type: state.background.type, background_value: state.background.value,
      background_opacity: state.background.opacity, custom_image_url: state.background.customImage,
      background_x: state.background.x ?? 50, background_y: state.background.y ?? 50,
      background_zoom: state.background.zoom ?? 100,
      color_rules_enabled: state.colorRulesEnabled, last_view: state.currentView
    });
    setBackgroundBusy(false);
    closeBackgroundModal(true);
    showToast('Fondo guardado', 'success');
  } catch (error) {
    document.getElementById('background-status').textContent = `No se guardó el fondo: ${error.message}. Puedes reintentar con Aplicar.`;
    setBackgroundBusy(false);
  }
}

function renderBgColors() {
  const grid = document.getElementById('bg-color-grid');
  grid.innerHTML = BG_SOLID_COLORS.map(color => {
    const selected = state.background.type === 'color' && state.background.value === color ? 'selected' : '';
    return `<div class="bg-swatch ${selected}" data-type="color" data-value="${color}" style="background:${color};"></div>`;
  }).join('');

  grid.querySelectorAll('.bg-swatch').forEach(swatch => {
    swatch.addEventListener('click', () => {
      state.background.type = 'color';
      state.background.value = swatch.dataset.value;
      renderBgColors();
      renderBgGradients();
      applyBackground();
    });
  });
}

function renderBgGradients() {
  const grid = document.getElementById('bg-gradient-grid');
  grid.innerHTML = BG_GRADIENTS.map(g => {
    const selected = state.background.type === 'gradient' && state.background.value === g.value ? 'selected' : '';
    return `<div class="bg-gradient-swatch ${selected}" data-type="gradient" data-value="${g.value}" style="background:${g.value};" title="${g.name}"></div>`;
  }).join('');

  grid.querySelectorAll('.bg-gradient-swatch').forEach(swatch => {
    swatch.addEventListener('click', () => {
      state.background.type = 'gradient';
      state.background.value = swatch.dataset.value;
      renderBgColors();
      renderBgGradients();
      applyBackground();
    });
  });
}

function renderBgImagePreview() {
  const container = document.getElementById('bg-image-preview-container');
  if (state.background.type === 'image' && state.background.customImage) {
    container.innerHTML = `
      <div class="bg-image-preview">
        <button class="remove-image" id="remove-bg-image" aria-label="Quitar imagen de fondo"><i class="fas fa-times"></i></button>
      </div>`;
    container.querySelector('.bg-image-preview').style.backgroundImage = `url("${new URL(state.background.customImage).href.replace(/"/g, '%22')}")`;
    document.getElementById('remove-bg-image').addEventListener('click', async () => {
      state.background.type = 'default';
      state.background.customImage = null;
      state.background.value = null;
      renderBgImagePreview();
      applyBackground();
      document.getElementById('background-status').textContent = 'Pulsa Aplicar para guardar el cambio.';
    });
  } else {
    container.innerHTML = '';
  }
}

async function handleBgImageUpload(file) {
  if (!file || !backgroundSession || backgroundSession.busy) return;

  const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
  const extensions = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp' };
  if (!file.size || file.size > MAX_IMAGE_SIZE || extensions[file.name.split('.').at(-1).toLowerCase()] !== file.type) {
    showToast('Selecciona una imagen JPG, PNG, GIF o WebP de hasta 10 MB.', 'error');
    return;
  }

  showToast('Subiendo fondo...', 'info');
  setBackgroundBusy(true);
  document.getElementById('background-status').textContent = 'Subiendo imagen…';

  try {
    const result = await window.api.uploadImageToCloudinary(file);
    if (state.background.type === 'default') state.background.opacity = 30;
    state.background.type = 'image';
    state.background.customImage = result.url;
    Object.assign(state.background, { x: 50, y: 50, zoom: 100 });
    state.background.value = result.url;
    renderBgImagePreview();
    renderBgColors();
    renderBgGradients();
    applyBackground();
    updateBackgroundVisibility();
    document.getElementById('background-status').textContent = 'Imagen subida. Pulsa Aplicar para guardar el fondo.';
  } catch (error) {
    console.error('Error uploading background:', error);
    document.getElementById('background-status').textContent = error.message || 'No se pudo subir la imagen. Reintenta seleccionándola.';
  } finally {
    setBackgroundBusy(false);
    document.getElementById('bg-file-input').value = '';
  }
}

function applyBackground() {
  const layer = document.getElementById('bg-layer');
  const opacity = state.background.opacity / 100;

  if (state.background.type === 'color' && state.background.value) {
    layer.style.background = state.background.value;
    layer.style.opacity = 1 - opacity;
    layer.style.backgroundImage = 'none';
  } else if (state.background.type === 'gradient' && state.background.value) {
    layer.style.background = state.background.value;
    layer.style.backgroundImage = state.background.value;
    layer.style.opacity = 1 - opacity;
  } else if (state.background.type === 'image' && state.background.customImage) {
    layer.style.background = '';
    layer.style.backgroundImage = `url("${new URL(state.background.customImage).href.replace(/"/g, '%22')}")`;
    layer.style.backgroundSize = 'cover';
    layer.style.backgroundPosition = 'center';
    layer.style.opacity = 1 - opacity;
  } else {
    layer.style.background = 'none';
    layer.style.opacity = 0;
  }
  document.body.classList.toggle('has-custom-background', state.background.type !== 'default');
  const preview = document.getElementById('background-preview');
  preview.style.backgroundImage = layer.style.backgroundImage;
  preview.style.backgroundColor = state.background.type === 'color' ? state.background.value : 'var(--bg-primary)';
  preview.style.setProperty('--preview-overlay-opacity', String(opacity));
  updateBackgroundFrame();
}

async function resetBackground() {
  state.background = { type: 'default', value: null, opacity: 85, customImage: null };
  applyBackground();
  renderBgColors();
  renderBgGradients();
  renderBgImagePreview();
  updateBackgroundVisibility();
  document.getElementById('background-status').textContent = 'Pulsa Aplicar para guardar el fondo predeterminado.';
}

// ---- DRAG AND DROP ----
function setupDragAndDrop() {
  // ---- CARD DRAG AND DROP ----
  const cards = document.querySelectorAll('.kanban-card');
  const dropZones = document.querySelectorAll('.kanban-cards');
  let cardDropHandled = false;

  function getCardAfterElement(container, pointerY) {
    const availableCards = [...container.querySelectorAll('.kanban-card:not(.dragging)')];

    return availableCards.reduce((closest, card) => {
      const box = card.getBoundingClientRect();
      const offset = pointerY - box.top - box.height / 2;
      if (offset < 0 && offset > closest.offset) return { offset, card };
      return closest;
    }, { offset: Number.NEGATIVE_INFINITY, card: null }).card;
  }

  cards.forEach(card => {
    card.addEventListener('dragstart', (e) => {
      e.stopPropagation();
      cardDropHandled = false;
      card.classList.add('dragging');
      e.dataTransfer.setData('text/plain', card.dataset.id);
      e.dataTransfer.effectAllowed = 'move';
    });

    card.addEventListener('dragend', (e) => {
      e.stopPropagation();
      card.classList.remove('dragging');
      dropZones.forEach(zone => zone.classList.remove('drag-over'));
      if (!cardDropHandled) renderKanban();
    });
  });

  dropZones.forEach(zone => {
    zone.addEventListener('dragover', (e) => {
      if (!e.dataTransfer.types.includes('text/plain')) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      zone.classList.add('drag-over');

      const draggingCard = document.querySelector('.kanban-card.dragging');
      if (!draggingCard) return;
      const nextCard = getCardAfterElement(zone, e.clientY);
      if (nextCard) zone.insertBefore(draggingCard, nextCard);
      else zone.appendChild(draggingCard);
    });

    zone.addEventListener('dragleave', (e) => {
      if (!zone.contains(e.relatedTarget)) {
        zone.classList.remove('drag-over');
      }
    });

    zone.addEventListener('drop', async (e) => {
      if (!e.dataTransfer.types.includes('text/plain')) return;
      e.preventDefault();
      cardDropHandled = true;
      zone.classList.remove('drag-over');
      const taskId = parseInt(e.dataTransfer.getData('text/plain'));
      const newEstado = zone.dataset.estado;
      const task = state.tasks.find(t => t.id === taskId);
      const newColumn = state.columns.find(column => column.label === newEstado);
      const newPosition = [...zone.querySelectorAll('.kanban-card')]
        .findIndex(card => parseInt(card.dataset.id) === taskId);

      if (!task || !newColumn || newPosition < 0) {
        renderKanban();
        return;
      }

      const oldColumn = state.columns.find(column => column.label === task.estado);
      const changedColumn = task.columnId !== newColumn.id;
      const changedPosition = task.positionOrder !== newPosition;

      if (!changedColumn && !changedPosition) return;

      try {
        await window.api.reorderTask(state.currentBoardId, taskId, newColumn.id, newPosition);
        await loadState();
        renderKanban();
        if (newColumn.isDone && (!oldColumn || !oldColumn.isDone)) playCelebration();
      } catch (error) {
        console.error(error);
        showToast('No se pudo mover la tarea', 'error');
        await loadState();
        renderKanban();
      }
    });
  });

  // ---- COLUMN DRAG AND DROP ----
  const columns = document.querySelectorAll('.kanban-column');
  const board = document.getElementById('kanban-board');

  columns.forEach(col => {
    col.addEventListener('dragstart', (e) => {
      if (!e.target.classList.contains('kanban-column')) return;
      e.dataTransfer.setData('text/column-id', col.dataset.id);
      e.dataTransfer.effectAllowed = 'move';
      
      // Delay the class so the drag preview stays solid while the original space is marked.
      setTimeout(() => {
        col.classList.add('dragging-col');
        col.style.opacity = '';
      }, 0);
    });

    col.addEventListener('dragover', (e) => {
      if (!e.dataTransfer.types.includes('text/column-id')) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      
      const draggingCol = document.querySelector('.dragging-col');
      if (draggingCol && draggingCol !== col) {
        const rect = col.getBoundingClientRect();
        const next = (e.clientX - rect.left) > (rect.width / 2);
        if (next) {
          col.parentNode.insertBefore(draggingCol, col.nextSibling);
        } else {
          col.parentNode.insertBefore(draggingCol, col);
        }
      }
    });

    col.addEventListener('dragend', async (e) => {
      if (!e.target.classList.contains('kanban-column')) return;
      col.classList.remove('dragging-col');
      col.style.opacity = '1';
      
      const newOrderIds = Array.from(board.querySelectorAll('.kanban-column')).map(c => parseInt(c.dataset.id));
      
      // Update local state positions
      state.columns.forEach(c => {
        c.positionOrder = newOrderIds.indexOf(c.id);
      });
      state.columns.sort((a, b) => a.positionOrder - b.positionOrder);
      
      const colId = parseInt(col.dataset.id);
      const newPos = newOrderIds.indexOf(colId);
      
      try {
        await window.api.reorderColumn(state.currentBoardId, colId, newPos);
        await loadState();
        renderKanban();
      } catch (err) {
        console.error(err);
        showToast('Error al reordenar la columna', 'error');
        await loadState();
        renderKanban();
      }
    });
  });
}


const CELEBRATION_EFFECTS = {
  bounce: 'effect-bounce',
  fall: 'effect-fall',
  spin: 'effect-spin',
  slide: 'effect-slide'
};

// ---- CELEBRATION LOGIC ----
function playCelebration() {
  const container = document.getElementById('celebration-container');
  container.innerHTML = ''; // clear

  // 1. Confetti
  const colors = ['#ff5ac4', '#00c875', '#579bfc', '#fdab3d', '#e2445c'];
  for (let i = 0; i < 60; i++) {
    const conf = document.createElement('div');
    conf.className = 'confetti';
    conf.style.left = Math.random() * 100 + 'vw';
    conf.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
    conf.style.animationDuration = (Math.random() * 2 + 2) + 's';
    container.appendChild(conf);
  }

  // 2. Hologram Images
  if (state.celebrationImages && state.celebrationImages.length > 0) {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const effectiveIntensity = prefersReducedMotion ? 1 : state.celebrationIntensity;

    // Choose images uniquely if possible
    let available = [...state.celebrationImages];
    // Simple shuffle
    available.sort(() => Math.random() - 0.5);

    const imageCount = Math.min(effectiveIntensity, available.length > 0 ? (state.celebrationImages.length >= effectiveIntensity ? effectiveIntensity : available.length) : 1);

    const effect = CELEBRATION_EFFECTS[state.celebrationEffect] ? state.celebrationEffect : 'bounce';
    const effectClass = CELEBRATION_EFFECTS[effect];
    const duration = state.celebrationDuration || 1.5;

    const baseX = 40; // vw (approx center, adjusting for image width)
    const baseY = 30; // vh (approx center, adjusting for image height)

    const CELEBRATION_STAGGER_MS = 100;

    for (let i = 0; i < imageCount; i++) {
      // Loop available if intensity > available
      const src = available[i % available.length];
      const img = document.createElement('img');
      img.src = src;
      img.classList.add('celebration-img', effectClass);

      const offsetX = (Math.random() * 30 - 15); // larger vw offset (-15 to +15)
      const offsetY = (Math.random() * 30 - 15); // larger vh offset (-15 to +15)

      img.style.left = `${baseX + offsetX}vw`;
      img.style.top = `${baseY + offsetY}vh`;

      img.style.animationDelay = `${i * CELEBRATION_STAGGER_MS}ms`;
      img.style.setProperty('--celebration-duration', `${duration}s`);

      const rotation = Math.floor(Math.random() * 21) - 10;
      img.style.setProperty('--celebration-rotation', `${rotation}deg`);

      const scale = 0.9 + Math.random() * 0.2;
      img.style.setProperty('--celebration-scale', scale);

      container.appendChild(img);
    }

    // Cleanup after animation
    const maxStagger = (imageCount - 1) * CELEBRATION_STAGGER_MS;
    const durationMs = duration * 1000;
    const cleanupMs = durationMs + maxStagger + 250;

    setTimeout(() => {
      container.innerHTML = '';
    }, cleanupMs);
  } else {
    setTimeout(() => {
      container.innerHTML = '';
    }, 4000);
  }
}

// ---- ANIMATION SETTINGS ----
let showingAllImages = false;

function renderAnimationImages() {
  const grid = document.getElementById('anim-img-grid');
  if (!grid) return;
  
  const images = state.celebrationImages || [];
  const limit = 6;
  const hasMore = images.length > limit;
  const visibleImages = showingAllImages ? images : images.slice(0, limit);
  
  let html = visibleImages.map((img, idx) => `
    <div class="anim-img-item">
      <button class="remove-btn" data-idx="${idx}" aria-label="Quitar imagen del widget"><i class="fas fa-times"></i></button>
    </div>
  `).join('');

  grid.innerHTML = html;
  grid.querySelectorAll('.anim-img-item').forEach((element, index) => {
    element.style.backgroundImage = `url("${new URL(visibleImages[index]).href.replace(/"/g, '%22')}")`;
  });
  
  // Apply max-height and scrolling when expanded.
  if (showingAllImages) {
    grid.style.maxHeight = '280px';
    grid.style.overflowY = 'auto';
    grid.style.paddingRight = '4px';
  } else {
    grid.style.maxHeight = 'none';
    grid.style.overflowY = 'visible';
    grid.style.paddingRight = '0';
  }

  const toggleContainer = document.getElementById('anim-img-toggle-container');
  if (toggleContainer) {
    if (hasMore) {
      if (showingAllImages) {
        toggleContainer.innerHTML = `
          <button class="btn btn-ghost toggle-more-btn" style="width: 100%; font-size: 13px;">
            <i class="fas fa-chevron-up"></i> Ver menos
          </button>
        `;
      } else {
        const remaining = images.length - limit;
        toggleContainer.innerHTML = `
          <button class="btn btn-ghost toggle-more-btn" style="width: 100%; font-size: 13px;">
            <i class="fas fa-plus"></i> Mostrar ${remaining} imágenes más
          </button>
        `;
      }
      
      const toggleBtn = toggleContainer.querySelector('.toggle-more-btn');
      toggleBtn.addEventListener('click', () => {
        showingAllImages = !showingAllImages;
        renderAnimationImages();
      });
    } else {
      toggleContainer.innerHTML = '';
    }
  }

  grid.querySelectorAll('.remove-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const idx = parseInt(btn.dataset.idx);
      state.celebrationImages.splice(idx, 1);
      persistWidget();
      renderAnimationImages();
    });
  });

  const effectSelect = document.getElementById('celebration-effect-select');
  if (effectSelect) {
    effectSelect.value = CELEBRATION_EFFECTS[state.celebrationEffect] ? state.celebrationEffect : 'bounce';
  }

  const durationInput = document.getElementById('celebration-duration');
  if (durationInput) {
    durationInput.value = state.celebrationDuration || 1.5;
    document.getElementById('celebration-duration-label').textContent = `${state.celebrationDuration || 1.5}s`;
  }

  const intensityInput = document.getElementById('celebration-intensity');
  if (intensityInput) {
    intensityInput.value = state.celebrationIntensity || 1;
    document.getElementById('celebration-intensity-label').textContent = state.celebrationIntensity || 1;
  }
}

async function handleAnimationUpload(fileList) {
  if (!fileList || fileList.length === 0) return;

  const files = Array.from(fileList);
  if (!widgetLoaded) {
    showToast('Reintenta cargar los ajustes del widget antes de subir imágenes.', 'error');
    return;
  }
  const imageFiles = files.filter(file => file.type && file.type.startsWith('image/'));

  if (imageFiles.length === 0) {
    showToast('No se encontraron imágenes válidas.', 'error');
    return;
  }

  const MAX_IMAGE_SIZE = 10 * 1024 * 1024; // 10 MB
  const validImageFiles = imageFiles.filter(file => file.size <= MAX_IMAGE_SIZE);

  if (validImageFiles.length < imageFiles.length) {
    showToast(`Se omitieron ${imageFiles.length - validImageFiles.length} imágenes por exceder 10MB.`, 'warning');
  }

  if (validImageFiles.length === 0) return;

  if (!state.celebrationImages) state.celebrationImages = [];
  if (state.celebrationImages.length + validImageFiles.length > 500) {
    showToast('El widget admite hasta 500 imágenes. Elimina algunas antes de subir más.', 'error');
    return;
  }

  const CONCURRENCY = 4;
  let completed = 0;
  const total = validImageFiles.length;
  let successCount = 0;
  let failCount = 0;

  showToast(`Subiendo imágenes... 0/${total}`, 'info');

  for (let i = 0; i < validImageFiles.length; i += CONCURRENCY) {
    const batch = validImageFiles.slice(i, i + CONCURRENCY);

    const results = await Promise.allSettled(
      batch.map(file => window.api.uploadImageToCloudinary(file))
    );

    for (const result of results) {
      completed++;
      if (result.status === 'fulfilled') {
        state.celebrationImages.push(result.value.url);
        successCount++;
      } else {
        console.error('Error al subir imagen:', result.reason);
        failCount++;
      }
      showToast(`Subiendo imágenes... ${completed}/${total}`, 'info');
    }

    // Save and render after each batch to show partial progress
    await persistWidget();
    renderAnimationImages();
  }

  if (failCount === 0) {
    showToast(`${successCount} imágenes subidas correctamente.`, 'success');
  } else {
    showToast(`${successCount} subidas, ${failCount} fallidas.`, 'warning');
  }
}

// ---- COLUMN MODAL ----
let widgetSaveQueue = Promise.resolve();
let widgetSaveTimer;
let widgetLoaded = false;
let widgetRevision = 0;
let widgetDirty = false;

function widgetSnapshot() {
  return { images: [...(state.celebrationImages || [])], effect: state.celebrationEffect || 'bounce', duration: Number(state.celebrationDuration || 1.5), intensity: Number(state.celebrationIntensity || 1) };
}

function widgetStatus(message, retry = false) {
  document.getElementById('widget-save-status').textContent = message;
  document.getElementById('widget-save-retry').classList.toggle('hidden', !retry);
}

async function loadWidgetPreferences() {
  try {
    const preferences = await window.api.getWidgetPreferences();
    state.celebrationImages = preferences?.images || [];
    state.celebrationEffect = preferences?.effect || 'bounce';
    state.celebrationDuration = Number(preferences?.duration || 1.5);
    state.celebrationIntensity = preferences?.intensity || 1;
    widgetLoaded = true;
    widgetStatus('Preferencias personales guardadas en tu cuenta.');
    const legacy = readLocalPreferences(`${STORAGE_KEY}-legacy-widget`) || readLocalPreferences(STORAGE_KEY) || {};
    if (legacy.celebrationImages?.length || legacy.celebrationEffect || legacy.celebrationDuration) {
      localStorage.setItem(`${STORAGE_KEY}-legacy-widget`, JSON.stringify(legacy));
      document.getElementById('widget-import-local').classList.remove('hidden');
    }
  } catch (error) {
    widgetStatus('No se pudieron cargar tus preferencias. Reintenta para evitar reemplazarlas.', true);
  }
}

function scheduleWidgetSave() {
  widgetDirty = true;
  clearTimeout(widgetSaveTimer);
  widgetStatus('Cambios pendientes de guardar…');
  widgetSaveTimer = setTimeout(() => persistWidget(), 250);
}

function persistWidget() {
  clearTimeout(widgetSaveTimer);
  widgetSaveTimer = null;
  if (!widgetLoaded) {
    widgetStatus('Primero reintenta cargar tus preferencias.', true);
    return Promise.resolve(false);
  }
  const snapshot = widgetSnapshot();
  widgetDirty = true;
  const revision = ++widgetRevision;
  widgetStatus('Guardando…');
  widgetSaveQueue = widgetSaveQueue.then(async () => {
    try {
      await window.api.saveWidgetPreferences(snapshot);
      if (revision === widgetRevision && !widgetSaveTimer) {
        widgetDirty = false;
        widgetStatus('Guardado en tu cuenta.');
      }
      return true;
    } catch (error) {
      if (revision === widgetRevision) widgetStatus(`No se guardaron los cambios: ${error.message}`, true);
      return false;
    }
  });
  return widgetSaveQueue;
}

function applySubjectLabel() {
  document.querySelectorAll('[data-subject-label], th.col-materia').forEach((element) => { element.textContent = state.subjectLabel; });
  document.querySelector('#rule-column option[value="materia"]').textContent = state.subjectLabel;
  ['error-materia', 'edit-error-materia'].forEach((id) => { document.getElementById(id).textContent = `Selecciona ${state.subjectLabel}`; });
  const manageButton = document.getElementById('btn-manage-subjects');
  const manageLabel = `Gestionar ${state.subjectLabel}`;
  manageButton.querySelector('span').textContent = manageLabel;
  manageButton.setAttribute('aria-label', manageLabel);
  if (!manageButton.disabled) manageButton.title = manageLabel;
}

let removalColumnId = null;
let removalBoardId = null;
let removalFocus;

function closeColumnRemoval() {
  document.getElementById('modal-column-removal').classList.add('hidden');
  removalFocus?.focus();
}

function openColumnRemoval(columnId) {
  if (!canWriteCurrentBoard()) return;
  const column = state.columns.find((candidate) => candidate.id === columnId);
  if (!column) return;
  removalColumnId = columnId;
  removalBoardId = state.currentBoardId;
  removalFocus = document.activeElement;
  const count = state.tasks.filter((card) => card.columnId === columnId).length;
  document.getElementById('column-removal-summary').textContent = `Eliminar «${column.label}». Contiene ${count} tarjeta(s) activa(s).`;
  replaceSelectOptions(document.getElementById('column-removal-target'), count ? 'Selecciona una columna de destino' : 'No mover tarjetas activas', state.columns.filter((candidate) => candidate.id !== columnId).map((candidate) => ({ value: candidate.id, label: candidate.label })));
  document.getElementById('column-removal-error').textContent = '';
  document.getElementById('column-removal-error').style.display = 'none';
  document.getElementById('modal-column-removal').classList.remove('hidden');
  document.getElementById('column-removal-target').focus();
}

async function confirmColumnRemoval() {
  const button = document.getElementById('column-removal-confirm');
  button.disabled = true;
  try {
    const destination = Number(document.getElementById('column-removal-target').value) || null;
    await window.api.deleteColumn(removalBoardId, removalColumnId, destination);
    closeColumnRemoval();
    closeColumnModal();
    await loadState();
    refreshCurrentView();
    showToast('Columna eliminada. Las tarjetas se conservaron.', 'success');
  } catch (error) {
    const message = document.getElementById('column-removal-error');
    message.textContent = error.message;
    message.style.display = 'block';
  } finally { button.disabled = false; }
}

let subjectDeletionId = null;
let subjectModalBoardId = null;
let subjectModalFocus;

function closeSubjectManager() {
  document.getElementById('modal-subjects').classList.add('hidden');
  subjectModalFocus?.focus();
}

function renderSubjectOptions() {
  document.getElementById('subject-options-list').innerHTML = (state.subjects || []).map((option) => `<div class="subject-option-row"><span style="border-left:4px solid ${safeColor(option.color)};padding-left:8px">${escapeHtml(option.name)}</span><button class="btn btn-ghost btn-sm" type="button" data-edit-subject="${option.id}">Editar</button><button class="btn btn-ghost btn-sm" type="button" data-delete-subject="${option.id}">Eliminar</button></div>`).join('') || '<p>No hay opciones. Añade la primera.</p>';
}

function openSubjectManager() {
  if (!canWriteCurrentBoard()) { showToast('Tu rol permite consultar las opciones, pero no modificarlas.', 'error'); return; }
  subjectModalBoardId = state.currentBoardId;
  document.getElementById('more-dropdown').classList.remove('open');
  subjectModalFocus = document.activeElement;
  document.getElementById('subject-field-label').value = state.subjectLabel;
  document.getElementById('subject-option-form').reset();
  document.getElementById('subject-option-id').value = '';
  document.getElementById('subject-delete-panel').classList.add('hidden');
  document.getElementById('subjects-status').textContent = '';
  renderSubjectOptions();
  document.getElementById('modal-subjects').classList.remove('hidden');
  document.getElementById('subject-field-label').focus();
}

async function refreshSubjectCatalog() {
  const selected = ['task-materia', 'edit-materia'].map((id) => state.subjects.find((option) => option.name === document.getElementById(id).value)?.id);
  await loadState();
  populateCatalogSelects();
  ['task-materia', 'edit-materia'].forEach((id, index) => {
    const option = (state.subjects || []).find((candidate) => candidate.id === selected[index]);
    document.getElementById(id).value = option?.name || '';
  });
  renderSubjectOptions();
  refreshCurrentView();
}

async function runSubjectMutation(button, operation) {
  button.disabled = true;
  try {
    await operation();
    await refreshSubjectCatalog();
    document.getElementById('subjects-status').textContent = 'Cambios guardados.';
  } catch (error) { document.getElementById('subjects-status').textContent = error.message; }
  finally { button.disabled = false; }
}

function setupPersonalizationListeners() {
  window.addEventListener('beforeunload', (event) => {
    if (!widgetDirty) return;
    event.preventDefault();
    event.returnValue = '';
  });
  document.getElementById('btn-menu-widget').addEventListener('click', () => {
    document.getElementById('more-dropdown').classList.remove('open');
    switchView('kanban', { persist: false });
    document.getElementById('kanban-settings').classList.remove('hidden');
  });
  ['modal-subjects', 'modal-column-removal'].forEach((id) => {
    const modal = document.getElementById(id);
    modal.addEventListener('keydown', (event) => {
      if (event.key !== 'Tab') return;
      const controls = [...modal.querySelectorAll('button:not(:disabled), input:not([type="hidden"]), select')].filter((control) => control.offsetParent !== null);
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    });
  });
  ['column-removal-close', 'column-removal-cancel'].forEach((id) => document.getElementById(id).addEventListener('click', closeColumnRemoval));
  document.getElementById('column-removal-confirm').addEventListener('click', confirmColumnRemoval);
  ['subjects-close', 'subjects-done'].forEach((id) => document.getElementById(id).addEventListener('click', closeSubjectManager));
  document.getElementById('btn-manage-subjects').addEventListener('click', openSubjectManager);
  document.getElementById('subject-label-form').addEventListener('submit', (event) => {
    event.preventDefault();
    runSubjectMutation(event.submitter, () => window.api.saveSubjectSettings(subjectModalBoardId, document.getElementById('subject-field-label').value.trim()));
  });
  document.getElementById('subject-option-reset').addEventListener('click', () => {
    document.getElementById('subject-option-form').reset();
    document.getElementById('subject-option-id').value = '';
    document.getElementById('subject-option-name').focus();
  });
  document.getElementById('subject-option-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const id = Number(document.getElementById('subject-option-id').value);
    const option = { name: document.getElementById('subject-option-name').value.trim(), color: document.getElementById('subject-option-color').value };
    runSubjectMutation(event.submitter, async () => {
      if (id) await window.api.updateSubject(subjectModalBoardId, id, option);
      else await window.api.createSubject(subjectModalBoardId, option);
      document.getElementById('subject-option-form').reset();
      document.getElementById('subject-option-id').value = '';
    });
  });
  document.getElementById('subject-options-list').addEventListener('click', (event) => {
    const edit = event.target.closest('[data-edit-subject]');
    const remove = event.target.closest('[data-delete-subject]');
    const option = state.subjects.find((candidate) => candidate.id === Number(edit?.dataset.editSubject || remove?.dataset.deleteSubject));
    if (!option) return;
    if (edit) {
      document.getElementById('subject-option-id').value = option.id;
      document.getElementById('subject-option-name').value = option.name;
      document.getElementById('subject-option-color').value = option.color;
      document.getElementById('subject-option-name').focus();
    } else {
      subjectDeletionId = option.id;
      document.getElementById('subject-delete-summary').textContent = `Eliminar «${option.name}». Puedes reemplazarla en todas las tarjetas, incluidas las de la papelera, o dejarlas sin asignar.`;
      replaceSelectOptions(document.getElementById('subject-replacement'), 'Dejar sin asignar', state.subjects.filter((candidate) => candidate.id !== option.id).map((candidate) => ({ value: candidate.id, label: candidate.name })));
      document.getElementById('subject-delete-panel').classList.remove('hidden');
      document.getElementById('subject-replacement').focus();
    }
  });
  document.getElementById('subject-delete-cancel').addEventListener('click', () => document.getElementById('subject-delete-panel').classList.add('hidden'));
  document.getElementById('subject-delete-confirm').addEventListener('click', (event) => runSubjectMutation(event.currentTarget, async () => {
    await window.api.deleteSubject(subjectModalBoardId, subjectDeletionId, Number(document.getElementById('subject-replacement').value) || null);
    document.getElementById('subject-delete-panel').classList.add('hidden');
  }));
  document.getElementById('widget-save-retry').addEventListener('click', async () => {
    if (widgetLoaded) await persistWidget();
    else { await loadWidgetPreferences(); renderAnimationImages(); }
  });
  document.getElementById('widget-import-local').addEventListener('click', async () => {
    if (!widgetLoaded) return;
    if (!await showConfirmModal('¿Recuperar las imágenes y ajustes guardados en este navegador? Reemplazarán el widget de tu cuenta.')) return;
    const legacy = readLocalPreferences(`${STORAGE_KEY}-legacy-widget`) || {};
    state.celebrationImages = legacy.celebrationImages || [];
    state.celebrationEffect = CELEBRATION_EFFECTS[legacy.celebrationEffect] ? legacy.celebrationEffect : 'bounce';
    state.celebrationDuration = Math.min(3, Math.max(0.8, Number(legacy.celebrationDuration) || 1.5));
    state.celebrationIntensity = Math.min(5, Math.max(1, Number(legacy.celebrationIntensity) || 1));
    if (await persistWidget()) {
      localStorage.removeItem(`${STORAGE_KEY}-legacy-widget`);
      saveState();
      document.getElementById('widget-import-local').classList.add('hidden');
    }
    renderAnimationImages();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (!document.getElementById('modal-subjects').classList.contains('hidden')) closeSubjectManager();
    if (!document.getElementById('modal-column-removal').classList.contains('hidden')) closeColumnRemoval();
  });
  [document.getElementById('celebration-duration'), document.getElementById('celebration-intensity')].forEach((input) => input.addEventListener('change', () => persistWidget()));
}

let editingColumnId = null;

function openColumnModal(colId = null) {
  editingColumnId = colId;
  const modal = document.getElementById('modal-edit-column');
  const title = document.getElementById('modal-col-title');
  const deleteBtn = document.getElementById('modal-col-delete');

  document.getElementById('error-col-name').classList.remove('visible');
  document.getElementById('col-name').classList.remove('error');

  if (colId) {
    const col = state.columns.find(c => c.id === colId);
    if (!col) return;
    title.innerHTML = '<i class="fas fa-edit" style="color:var(--accent);margin-right:8px;"></i>Editar Columna';
    document.getElementById('col-name').value = col.label;
    document.getElementById('col-color').value = col.color;
    document.getElementById('col-is-done').checked = col.isDone;
    deleteBtn.style.display = 'block';
  } else {
    title.innerHTML = '<i class="fas fa-columns" style="color:var(--accent);margin-right:8px;"></i>Nueva Columna';
    document.getElementById('col-name').value = '';
    document.getElementById('col-color').value = '#00c875'; // default
    document.getElementById('col-is-done').checked = false;
    deleteBtn.style.display = 'none';
  }

  modal.classList.remove('hidden');
}

function closeColumnModal() {
  document.getElementById('modal-edit-column').classList.add('hidden');
  editingColumnId = null;
}

async function saveColumn() {
  const nameInput = document.getElementById('col-name');
  const name = nameInput.value.trim();
  const color = document.getElementById('col-color').value;
  const isDone = document.getElementById('col-is-done').checked;

  if (!name) {
    nameInput.classList.add('error');
    document.getElementById('error-col-name').classList.add('visible');
    return;
  }

  try {
    const payload = { name, color, is_done: isDone };
    if (editingColumnId) {
      // Edit existing
      await window.api.updateColumn(state.currentBoardId, editingColumnId, payload);
    } else {
      // Create new
      await window.api.createColumn(state.currentBoardId, payload);
    }

    await loadState();
    closeColumnModal();
    refreshCurrentView();
    showToast(editingColumnId ? 'Columna actualizada' : 'Columna creada', 'success');
  } catch (error) {
    console.error(error);
    showToast('Error al guardar columna', 'error');
  }
}

async function deleteColumn() {
  if (!editingColumnId) return;
  openColumnRemoval(editingColumnId);
}

// ---- SEARCH ----
function handleSearch(query) {
  state.searchQuery = query;
  refreshCurrentView();
}

// ---- UTILITY ----
function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = String(str ?? '');
  return div.innerHTML;
}

function replaceSelectOptions(select, placeholder, values) {
  const placeholderOption = new Option(placeholder, '');
  const options = values.map(({ value, label }) => new Option(label, value));
  select.replaceChildren(placeholderOption, ...options);
}

function escapeAttribute(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function safeColor(value, fallback) {
  return /^#[0-9a-fA-F]{6}$/.test(value || '') ? value : fallback;
}

function refreshCurrentView() {
  if (state.currentView === 'table') renderTable();
  else if (state.currentView === 'kanban') renderKanban();
  else renderMapView();
}

// ---- EVENT SETUP ----
function setupEventListeners() {
  const boardSelector = document.getElementById('board-selector');
  boardSelector.addEventListener('change', async (event) => {
    const previousBoardId = state.currentBoardId;
    boardSelector.disabled = true;
    state.currentBoardId = Number(event.target.value);

    try {
      localStorage.setItem(CURRENT_BOARD_KEY, String(state.currentBoardId));
      await loadState();
      populateCatalogSelects();
      applyBackground();
      switchView(state.currentView, { persist: false });
      renderBoardSelector();
    } catch (error) {
      state.currentBoardId = previousBoardId;
      localStorage.setItem(CURRENT_BOARD_KEY, String(previousBoardId));
      boardSelector.value = String(previousBoardId);
      showToast('No se pudo cambiar de tablero', 'error');
    } finally {
      boardSelector.disabled = false;
    }
  });

  document.getElementById('btn-create-board').addEventListener('click', () => openBoardModal('create'));
  document.getElementById('btn-edit-board').addEventListener('click', () => openBoardModal('edit'));
  document.getElementById('btn-duplicate-board').addEventListener('click', () => openBoardModal('duplicate'));
  document.getElementById('btn-toggle-board-archive').addEventListener('click', toggleBoardArchive);
  document.getElementById('btn-invite').addEventListener('click', openInvitationsModal);
  document.getElementById('btn-board-menu').addEventListener('click', (event) => {
    event.stopPropagation();
    document.getElementById('board-actions-dropdown').classList.toggle('open');
  });
  document.getElementById('board-menu-edit').addEventListener('click', () => {
    document.getElementById('board-actions-dropdown').classList.remove('open');
    openBoardModal('edit');
  });
  document.getElementById('board-menu-invite').addEventListener('click', () => {
    document.getElementById('board-actions-dropdown').classList.remove('open');
    openInvitationsModal();
  });
  document.getElementById('board-menu-project').addEventListener('click', openProjectModal);
  document.getElementById('board-menu-sprints').addEventListener('click', openSprintsModal);
  document.getElementById('board-menu-resources').addEventListener('click', openResourcesModal);
  document.getElementById('board-menu-project-tools').addEventListener('click', openProjectToolsModal);
  document.getElementById('board-menu-custom-fields').addEventListener('click', openCustomFieldsModal);
  document.getElementById('board-menu-duplicate').addEventListener('click', () => {
    document.getElementById('board-actions-dropdown').classList.remove('open');
    openBoardModal('duplicate');
  });
  document.getElementById('board-menu-export').addEventListener('click', exportCurrentBoard);
  document.getElementById('board-menu-import').addEventListener('click', () => {
    document.getElementById('board-actions-dropdown').classList.remove('open');
    openBoardImportModal();
  });
  document.getElementById('board-menu-archive').addEventListener('click', () => {
    document.getElementById('board-actions-dropdown').classList.remove('open');
    toggleBoardArchive();
  });
  document.getElementById('board-menu-delete').addEventListener('click', () => {
    document.getElementById('board-actions-dropdown').classList.remove('open');
    openBoardDeletionModal();
  });
  ['board-delete-close', 'board-delete-cancel'].forEach((id) => document.getElementById(id).addEventListener('click', closeBoardDeletionModal));
  document.getElementById('board-delete-confirmation').addEventListener('input', (event) => {
    document.getElementById('board-delete-submit').disabled = !boardDeletionSession || boardDeletionSession.busy || event.target.value !== boardDeletionSession.name;
  });
  document.getElementById('board-delete-submit').addEventListener('click', submitBoardDeletion);
  document.getElementById('modal-board-delete').addEventListener('keydown', (event) => {
    if (event.key !== 'Tab') return;
    const controls = [...event.currentTarget.querySelectorAll('button:not(:disabled), input:not(:disabled)')];
    if (!controls.length) return;
    const next = (controls.indexOf(document.activeElement) + (event.shiftKey ? -1 : 1) + controls.length) % controls.length;
    event.preventDefault(); controls[next].focus();
  });
  document.getElementById('modal-board-close').addEventListener('click', closeBoardModal);
  document.getElementById('modal-board-cancel').addEventListener('click', closeBoardModal);
  document.getElementById('modal-board-save').addEventListener('click', saveBoard);
  document.getElementById('modal-board-import-close').addEventListener('click', closeBoardImportModal);
  document.getElementById('modal-board-import-cancel').addEventListener('click', closeBoardImportModal);
  document.getElementById('modal-board-import-confirm').addEventListener('click', confirmBoardImport);
  document.getElementById('board-import-guide-open').addEventListener('click', () => openBoardImportGuide());
  document.getElementById('board-import-error-help').addEventListener('click', (event) => {
    openBoardImportGuide(event.currentTarget.dataset.helpTopic || 'basics');
  });
  document.getElementById('modal-board-import-guide-close').addEventListener('click', closeBoardImportGuide);
  document.getElementById('modal-board-import-guide-done').addEventListener('click', closeBoardImportGuide);
  document.getElementById('board-import-guide-copy-prompt').addEventListener('click', async () => {
    const prompt = document.getElementById('board-import-guide-prompt').textContent.trim();
    try {
      await navigator.clipboard.writeText(prompt);
      showToast('Prompt copiado.', 'success');
    } catch {
      showToast('No se pudo copiar el prompt. Puedes seleccionarlo manualmente.', 'error');
    }
  });
  document.getElementById('modal-card-attachments-close').addEventListener('click', closeCardAttachmentsModal);
  document.getElementById('modal-card-attachments-done').addEventListener('click', closeCardAttachmentsModal);
  document.getElementById('modal-attachment-viewer-close').addEventListener('click', closeAttachmentViewer);
  document.getElementById('modal-attachment-viewer-done').addEventListener('click', closeAttachmentViewer);
  document.getElementById('attachment-viewer-download').addEventListener('click', async () => {
    if (attachmentViewerTaskId && attachmentViewerAttachment) {
      await openAttachment(attachmentViewerTaskId, attachmentViewerAttachment, false);
    }
  });
  document.getElementById('modal-project-close').addEventListener('click', closeProjectModal);
  document.getElementById('modal-project-cancel').addEventListener('click', closeProjectModal);
  document.getElementById('modal-project-save').addEventListener('click', saveProject);
  document.getElementById('modal-custom-fields-close').addEventListener('click', closeCustomFieldsModal);
  document.getElementById('modal-custom-fields-cancel').addEventListener('click', closeCustomFieldsModal);
  document.getElementById('custom-field-add').addEventListener('click', () => resetCustomFieldForm());
  document.getElementById('custom-field-form-cancel').addEventListener('click', () => {
    document.getElementById('custom-field-form').classList.add('hidden');
    editingCustomFieldId = null;
  });
  document.getElementById('custom-field-type').addEventListener('change', updateCustomFieldFormVisibility);
  document.getElementById('custom-field-form').addEventListener('submit', saveCustomFieldDefinition);
  document.getElementById('custom-fields-list').addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-action]');
    const row = button?.closest('[data-field-id]');
    if (!button || !row) return;
    const fieldId = Number(row.dataset.fieldId);
    const definition = currentCustomFieldDefinitions.find((field) => Number(field.id) === fieldId);
    if (!definition) return;
    if (button.dataset.action === 'edit') {
      resetCustomFieldForm(definition);
      return;
    }
    if (!await showConfirmModal(`¿Eliminar el campo “${definition.name}” y sus valores en todas las tarjetas?`)) return;
    try {
      await window.api.deleteCustomField(state.currentBoardId, fieldId);
      showToast('Campo personalizado eliminado.', 'success');
      await openCustomFieldsModal();
    } catch (error) {
      showToast(error.message || 'No se pudo eliminar el campo personalizado.', 'error');
    }
  });
  document.getElementById('modal-sprints-close').addEventListener('click', closeSprintsModal);
  document.getElementById('modal-sprints-cancel').addEventListener('click', closeSprintsModal);
  document.getElementById('sprint-add').addEventListener('click', () => resetSprintForm());
  document.getElementById('sprint-form-cancel').addEventListener('click', () => {
    document.getElementById('sprint-form').classList.add('hidden');
    editingSprintId = null;
  });
  document.getElementById('sprint-form').addEventListener('submit', saveProjectSprint);
  document.getElementById('sprints-list').addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-action]');
    const row = button?.closest('[data-sprint-id]');
    if (!button || !row) return;
    const sprintId = Number(row.dataset.sprintId);
    const sprint = currentProjectSprints.find((candidate) => Number(candidate.id) === sprintId);
    if (!sprint) return;
    if (button.dataset.action === 'edit') {
      resetSprintForm(sprint);
      return;
    }
    if (!await showConfirmModal(`¿Eliminar el sprint “${sprint.name}”?`)) return;
    try {
      await window.api.deleteProjectSprint(state.currentBoardId, sprintId);
      showToast('Sprint eliminado.', 'success');
      await openSprintsModal();
    } catch (error) {
      showToast(error.message || 'No se pudo eliminar el sprint.', 'error');
    }
  });
  document.getElementById('modal-resources-close').addEventListener('click', closeResourcesModal);
  document.getElementById('modal-resources-cancel').addEventListener('click', closeResourcesModal);
  document.getElementById('resource-add').addEventListener('click', () => resetResourceForm());
  document.getElementById('resource-form-cancel').addEventListener('click', () => {
    document.getElementById('resource-form').classList.add('hidden');
    editingResourceId = null;
  });
  document.getElementById('resource-form').addEventListener('submit', saveProjectResource);
  document.getElementById('resources-list').addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-action]');
    const row = button?.closest('[data-resource-id]');
    if (!button || !row) return;
    const resourceId = Number(row.dataset.resourceId);
    const resource = currentProjectResources.find((candidate) => Number(candidate.id) === resourceId);
    if (!resource) return;
    if (button.dataset.action === 'edit') {
      resetResourceForm(resource);
      return;
    }
    if (!await showConfirmModal(`¿Eliminar el recurso “${resource.name}”?`)) return;
    try {
      await window.api.deleteProjectResource(state.currentBoardId, resourceId);
      showToast('Recurso eliminado.', 'success');
      await openResourcesModal();
    } catch (error) {
      showToast(error.message || 'No se pudo eliminar el recurso.', 'error');
    }
  });
  document.getElementById('modal-project-tools-close').addEventListener('click', closeProjectToolsModal);
  document.getElementById('modal-project-tools-cancel').addEventListener('click', closeProjectToolsModal);
  document.getElementById('project-views-list').addEventListener('click', (event) => {
    const button = event.target.closest('[data-view-id]');
    if (button) openProjectView(Number(button.dataset.viewId));
  });
  document.getElementById('board-import-file').addEventListener('change', (event) => {
    previewBoardImportFile(event.target.files[0]);
  });
  const importDropzone = document.getElementById('board-import-dropzone');
  ['dragenter', 'dragover'].forEach((eventName) => importDropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    importDropzone.classList.add('is-dragging');
  }));
  ['dragleave', 'drop'].forEach((eventName) => importDropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    importDropzone.classList.remove('is-dragging');
  }));
  importDropzone.addEventListener('drop', (event) => {
    const file = event.dataTransfer.files[0];
    previewBoardImportFile(file);
  });
  document.getElementById('modal-invitations-close').addEventListener('click', closeInvitationsModal);
  document.getElementById('invitation-form').addEventListener('submit', submitEmailInvitation);
  document.getElementById('invitation-link-generate').addEventListener('click', generateInvitationLink);
  document.getElementById('invitation-link-copy').addEventListener('click', copyInvitationLink);
  document.getElementById('invitations-refresh').addEventListener('click', loadInvitations);
  document.getElementById('invitation-list').addEventListener('click', handleInvitationAction);
  document.getElementById('member-list').addEventListener('change', handleMemberAction);
  document.getElementById('member-list').addEventListener('click', handleMemberAction);
  document.getElementById('leave-board').addEventListener('click', leaveCurrentBoard);
  document.getElementById('board-name').addEventListener('input', (event) => {
    event.target.classList.remove('error');
  });
  document.getElementById('board-name').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') saveBoard();
  });

  // Tab switching
  document.querySelectorAll('.tab[data-view]').forEach(tab => {
    tab.addEventListener('click', () => switchView(tab.dataset.view));
  });
  document.getElementById('map-location-filter').addEventListener('change', renderMapView);
  document.getElementById('map-location-list').addEventListener('click', (event) => {
    const row = event.target.closest('[data-task-id]');
    if (row) openTaskDetailModal(Number(row.dataset.taskId));
  });

  // Top buttons
  const btnAddCol = document.getElementById('btn-add-column');
  if (btnAddCol) btnAddCol.addEventListener('click', () => openColumnModal());

  const btnLogout = document.getElementById('btn-logout');
  if (btnLogout) {
    btnLogout.addEventListener('click', () => {
      localStorage.removeItem('andriu-token');
      window.location.href = 'login.html';
    });
  }

  const btnTheme = document.getElementById('btn-theme-toggle');
  if (btnTheme) {
    btnTheme.addEventListener('click', () => {
      document.body.classList.toggle('light-mode');
      const isLight = document.body.classList.contains('light-mode');
      localStorage.setItem('andriu-theme', isLight ? 'light' : 'dark');
      btnTheme.innerHTML = isLight ? '<i class="fas fa-sun"></i>' : '<i class="fas fa-moon"></i>';
    });
  }


  // New task modal
  document.getElementById('modal-task-close').addEventListener('click', closeNewTaskModal);
  document.getElementById('modal-task-cancel').addEventListener('click', closeNewTaskModal);
  document.getElementById('modal-task-save').addEventListener('click', validateAndCreateTask);
  document.querySelectorAll('.label-create-button').forEach((button) => {
    button.addEventListener('click', () => openLabelModal(button.dataset.picker));
  });
  document.getElementById('modal-label-close').addEventListener('click', closeLabelModal);
  document.getElementById('modal-label-cancel').addEventListener('click', closeLabelModal);
  document.getElementById('modal-label-save').addEventListener('click', createLabelFromModal);
  document.getElementById('label-name').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') createLabelFromModal();
  });

  // Clear errors on input
  ['task-name', 'task-materia', 'task-estado', 'task-priority', 'task-start-at', 'task-due-at'].forEach(id => {
    const el = document.getElementById(id);
    el.addEventListener('input', () => { el.classList.remove('error'); });
    el.addEventListener('change', () => { el.classList.remove('error'); });
  });

  // Allow Enter to submit new task
  document.getElementById('task-name').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') validateAndCreateTask();
  });

  // Search
  document.getElementById('btn-search').addEventListener('click', () => {
    const sc = document.getElementById('search-container');
    const btnSearch = document.getElementById('btn-search');
    sc.classList.toggle('open');
    btnSearch.style.display = sc.classList.contains('open') ? 'none' : '';
    if (sc.classList.contains('open')) document.getElementById('search-input').focus();
  });

  document.getElementById('search-close').addEventListener('click', () => {
    document.getElementById('search-container').classList.remove('open');
    document.getElementById('btn-search').style.display = '';
    document.getElementById('search-input').value = '';
    handleSearch('');
    document.getElementById('btn-search').focus();
  });

  document.getElementById('search-input').addEventListener('input', (e) => {
    handleSearch(e.target.value);
  });

  document.getElementById('member-filter').addEventListener('change', (event) => {
    state.memberFilter = event.target.value;
    refreshCurrentView();
  });

  // Sort menu
  document.getElementById('btn-sort').addEventListener('click', (e) => {
    e.stopPropagation();
    document.getElementById('sort-dropdown').classList.toggle('open');
    document.getElementById('more-dropdown').classList.remove('open');
  });

  document.querySelectorAll('.sort-option').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const sortField = btn.dataset.sort;
      const sortOrder = btn.dataset.order;
      state.sortBy = { field: sortField, order: sortOrder };
      document.getElementById('sort-dropdown').classList.remove('open');
      saveState();
      applySort();
      refreshCurrentView();
    });
  });

  // More menu
  document.getElementById('btn-more').addEventListener('click', (e) => {
    e.stopPropagation();
    document.getElementById('more-dropdown').classList.toggle('open');
    document.getElementById('sort-dropdown').classList.remove('open');
  });

  // Conditional coloring
  document.getElementById('btn-conditional-color').addEventListener('click', () => {
    document.getElementById('more-dropdown').classList.remove('open');
    openConditionalModal();
  });
  document.getElementById('btn-open-trash').addEventListener('click', () => {
    document.getElementById('more-dropdown').classList.remove('open');
    openTrashModal();
  });
  document.getElementById('modal-trash-close').addEventListener('click', closeTrashModal);
  document.getElementById('modal-trash-done').addEventListener('click', closeTrashModal);
  ['btn-open-archived-boards', 'board-menu-archived'].forEach((id) => document.getElementById(id).addEventListener('click', () => {
    document.getElementById('more-dropdown').classList.remove('open');
    document.getElementById('board-actions-dropdown').classList.remove('open');
    openArchivedBoardsModal();
  }));
  ['archived-boards-close', 'archived-boards-done'].forEach((id) => document.getElementById(id).addEventListener('click', closeArchivedBoardsModal));
  document.getElementById('archived-boards-refresh').addEventListener('click', refreshArchivedBoards);
  ['prev', 'next'].forEach((direction) => {
    document.getElementById(`archived-boards-${direction}`).addEventListener('click', () => { archivedBoardsOffset += direction === 'next' ? 25 : -25; refreshArchivedBoards(); });
    document.getElementById(`trash-${direction}`).addEventListener('click', () => { if (trashSession) { trashSession.offset += direction === 'next' ? 25 : -25; refreshTrash(); } });
  });
  ['modal-trash', 'modal-archived-boards'].forEach((id) => document.getElementById(id).addEventListener('keydown', (event) => {
    if (event.key !== 'Tab' || !document.getElementById('modal-confirm').classList.contains('hidden') || !document.getElementById('modal-board-delete').classList.contains('hidden')) return;
    const controls = [...event.currentTarget.querySelectorAll('button:not(:disabled)')];
    if (!controls.length) return;
    const next = (controls.indexOf(document.activeElement) + (event.shiftKey ? -1 : 1) + controls.length) % controls.length;
    event.preventDefault(); controls[next].focus();
  }));

  document.getElementById('modal-cond-close').addEventListener('click', closeConditionalModal);
  document.getElementById('modal-cond-cancel').addEventListener('click', closeConditionalModal);

  document.getElementById('toggle-color-rules').addEventListener('change', async (e) => {
    state.colorRulesEnabled = e.target.checked;
    refreshCurrentView();
    await persistBoardSettingsOrRestore();
  });

  document.getElementById('rule-column').addEventListener('change', updateRuleValueOptions);
  document.getElementById('btn-add-rule').addEventListener('click', addColorRule);

  // Background modal
  document.getElementById('btn-bg-settings').addEventListener('click', openBackgroundModal);
  document.getElementById('modal-bg-close').addEventListener('click', closeBackgroundModal);
  document.getElementById('modal-bg-apply').addEventListener('click', saveBackground);
  document.getElementById('btn-bg-reset').addEventListener('click', resetBackground);

  // Background tabs
  document.querySelectorAll('.bg-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.bg-tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.bg-panel').forEach(p => p.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById(`bg-panel-${tab.dataset.bgTab}`).classList.add('active');
    });
  });

  // Background opacity slider
  document.getElementById('bg-opacity').addEventListener('input', (e) => {
    state.background.opacity = 100 - parseInt(e.target.value);
    document.getElementById('opacity-value').textContent = e.target.value + '%';
    applyBackground();
  });

  // Background image upload
  document.getElementById('bg-file-input').addEventListener('change', (e) => {
    handleBgImageUpload(e.target.files[0]);
  });

  // Table cell clicks for editing
  document.getElementById('table-body').addEventListener('click', (e) => {
    const commentsButton = e.target.closest('.comment-count-badge');
    if (commentsButton) {
      openTaskDetailModal(Number(commentsButton.dataset.id));
      return;
    }
    const td = e.target.closest('td.cell-colored');
    if (td) {
      if (!canWriteCurrentBoard()) {
        showToast('Este tablero está disponible en modo de solo lectura', 'info');
        return;
      }
      const taskId = parseInt(td.dataset.id);
      const field = td.dataset.field;
      showCellDropdown(td, taskId, field);
      e.stopPropagation();
    }
  });

  // Kanban board click delegation
  document.getElementById('kanban-board').addEventListener('click', (e) => {
    const attachmentButton = e.target.closest('.card-attachment-btn');
    if (attachmentButton) {
      e.stopPropagation();
      openCardAttachments(Number(attachmentButton.dataset.id), attachmentButton);
      return;
    }

    // Comment/notes icon click
    const notesButton = e.target.closest('.notes-btn');
    if (notesButton) {
      e.stopPropagation();
      if (!canWriteCurrentBoard()) {
        showToast('Este tablero está disponible en modo de solo lectura', 'info');
        return;
      }
      const taskId = parseInt(notesButton.dataset.id);
      openNotesModal(taskId);
      return;
    }

    const commentsButton = e.target.closest('.comment-count-badge');
    if (commentsButton) {
      e.stopPropagation();
      openTaskDetailModal(Number(commentsButton.dataset.id));
      return;
    }

    // Column add buttons
    const addBtn = e.target.closest('.column-add') || e.target.closest('.kanban-add-item');
    if (addBtn) {
      openNewTaskModal(addBtn.dataset.estado);
      return;
    }

    // Card click → open detail modal (but not if clicking footer icons)
    const card = e.target.closest('.kanban-card');
    if (card && !e.target.closest('.card-footer')) {
      const taskId = parseInt(card.dataset.id);
      openTaskDetailModal(taskId);
      return;
    }
  });

  // Kanban card right-click → context menu
  document.getElementById('kanban-board').addEventListener('contextmenu', (e) => {
    const card = e.target.closest('.kanban-card');
    if (card && canWriteCurrentBoard()) {
      const taskId = parseInt(card.dataset.id);
      showContextMenu(e, taskId);
    }
  });

  // Kanban column edit click
  document.getElementById('kanban-board').addEventListener('click', (e) => {
    const editBtn = e.target.closest('.column-edit');
    if (editBtn) {
      e.stopPropagation();
      openColumnModal(parseInt(editBtn.dataset.id));
    }
  });

  // Kanban column delete click
  document.getElementById('kanban-board').addEventListener('click', async (e) => {
    const deleteBtn = e.target.closest('.column-delete');
    if (deleteBtn) {
      e.stopPropagation();
      const colId = parseInt(deleteBtn.dataset.id);
      const col = state.columns.find(c => c.id === colId);
      if (!col) return;
      
      openColumnRemoval(colId);
    }
  });

  // Column Modal Buttons
  document.getElementById('modal-col-close').addEventListener('click', closeColumnModal);
  document.getElementById('modal-col-cancel').addEventListener('click', closeColumnModal);
  document.getElementById('modal-col-save').addEventListener('click', saveColumn);
  document.getElementById('modal-col-delete').addEventListener('click', deleteColumn);

  // Animation Upload
  const animUploadInput = document.getElementById('anim-upload-input');
  if (animUploadInput) {
    animUploadInput.addEventListener('change', (e) => handleAnimationUpload(e.target.files));
  }
  const animFolderInput = document.getElementById('anim-folder-input');
  if (animFolderInput) {
    animFolderInput.addEventListener('change', (e) => handleAnimationUpload(e.target.files));
  }

  const effectSelect = document.getElementById('celebration-effect-select');
  if (effectSelect) {
    effectSelect.addEventListener('change', (e) => {
      const value = e.target.value;
      state.celebrationEffect = CELEBRATION_EFFECTS[value] ? value : 'bounce';
      persistWidget();
    });
  }

  const durationInput = document.getElementById('celebration-duration');
  if (durationInput) {
    durationInput.addEventListener('input', (e) => {
      const val = Number(e.target.value);
      document.getElementById('celebration-duration-label').textContent = `${val}s`;
      state.celebrationDuration = val;
      scheduleWidgetSave();
    });
  }

  const intensityInput = document.getElementById('celebration-intensity');
  if (intensityInput) {
    intensityInput.addEventListener('input', (e) => {
      const val = Number(e.target.value);
      document.getElementById('celebration-intensity-label').textContent = val;
      state.celebrationIntensity = val;
      scheduleWidgetSave();
    });
  }

  // Context menu actions
  document.getElementById('ctx-edit').addEventListener('click', () => {
    if (contextMenuTaskId) openEditTaskModal(contextMenuTaskId);
    closeContextMenu();
  });
  document.getElementById('ctx-notes').addEventListener('click', () => {
    if (contextMenuTaskId) openNotesModal(contextMenuTaskId);
    closeContextMenu();
  });
  document.getElementById('ctx-delete').addEventListener('click', () => {
    if (contextMenuTaskId) deleteTask(contextMenuTaskId);
    closeContextMenu();
  });

  // Task detail modal buttons
  document.getElementById('modal-detail-close').addEventListener('click', closeTaskDetailModal);
  document.getElementById('detail-btn-close').addEventListener('click', closeTaskDetailModal);
  document.getElementById('detail-btn-edit').addEventListener('click', () => {
    if (currentDetailTaskId) openEditTaskModal(currentDetailTaskId);
  });
  document.getElementById('detail-btn-copy-link').addEventListener('click', copyCurrentTaskLink);
  document.getElementById('detail-btn-transfer').addEventListener('click', openTaskTransferModal);
  document.getElementById('detail-btn-delete').addEventListener('click', () => {
    if (currentDetailTaskId) {
      deleteTask(currentDetailTaskId);
      closeTaskDetailModal();
    }
  });

  document.getElementById('modal-transfer-close').addEventListener('click', closeTaskTransferModal);
  document.getElementById('modal-transfer-cancel').addEventListener('click', closeTaskTransferModal);
  document.getElementById('task-transfer-form').addEventListener('submit', submitTaskTransfer);
  document.getElementById('transfer-operation').addEventListener('change', updateTaskTransferForm);
  document.getElementById('transfer-board').addEventListener('change', async (event) => {
    updateTaskTransferForm();
    await loadTaskTransferColumns(Number(event.target.value));
  });

  // Edit task modal buttons
  document.getElementById('modal-edit-close').addEventListener('click', closeEditTaskModal);
  document.getElementById('modal-edit-cancel').addEventListener('click', closeEditTaskModal);
  document.getElementById('modal-edit-save').addEventListener('click', validateAndSaveEdit);

  // Notes modal buttons
  document.getElementById('modal-notes-close').addEventListener('click', closeNotesModal);
  document.getElementById('modal-notes-cancel').addEventListener('click', closeNotesModal);
  document.getElementById('modal-notes-save').addEventListener('click', saveNotes);

  // Close dropdowns and context menu on outside click
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#cell-dropdown') && !e.target.closest('td.cell-colored')) {
      closeCellDropdown();
    }
    if (!e.target.closest('.toolbar-menu')) {
      document.getElementById('more-dropdown').classList.remove('open');
      const sortDrop = document.getElementById('sort-dropdown');
      if (sortDrop) sortDrop.classList.remove('open');
    }
    if (!e.target.closest('.board-actions-menu')) {
      document.getElementById('board-actions-dropdown').classList.remove('open');
    }
    if (!e.target.closest('#context-menu')) {
      closeContextMenu();
    }
  });

  // Close modals on overlay click
  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        if (overlay.id === 'modal-board-import-guide') {
          closeBoardImportGuide();
          return;
        }
        if (overlay.id === 'modal-card-attachments') {
          closeCardAttachmentsModal();
          return;
        }
        if (overlay.id === 'modal-attachment-viewer') {
          closeAttachmentViewer();
          return;
        }
        if (overlay.id === 'modal-background') { closeBackgroundModal(); return; }
        if (overlay.id === 'modal-new-task') { closeNewTaskModal(); return; }
        if (overlay.id === 'modal-board-delete') { closeBoardDeletionModal(); return; }
        if (overlay.id === 'modal-archived-boards') { closeArchivedBoardsModal(); return; }
        if (overlay.id === 'modal-trash') { closeTrashModal(); return; }
        if (overlay.id === 'modal-edit-task') { closeEditTaskModal(); return; }
        if (overlay.id === 'modal-label-manager') { closeLabelManager(); return; }
        overlay.classList.add('hidden');
      }
    });
  });

  // Keyboard shortcut: Escape to close modals/dropdowns/context menu
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!document.getElementById('modal-board-delete').classList.contains('hidden')) { closeBoardDeletionModal(); return; }
      if (!document.getElementById('modal-archived-boards').classList.contains('hidden')) { closeArchivedBoardsModal(); return; }
      if (!document.getElementById('modal-trash').classList.contains('hidden')) { closeTrashModal(); return; }
      if (!document.getElementById('modal-background').classList.contains('hidden')) { closeBackgroundModal(); return; }
      if (!document.getElementById('modal-label-manager').classList.contains('hidden')) { closeLabelManager(); return; }
      if (!document.getElementById('modal-new-task').classList.contains('hidden')) { closeNewTaskModal(); return; }
      if (!document.getElementById('modal-edit-task').classList.contains('hidden')) { closeEditTaskModal(); return; }
      const importGuide = document.getElementById('modal-board-import-guide');
      if (!importGuide.classList.contains('hidden')) {
        closeBoardImportGuide();
        return;
      }
      if (!document.getElementById('modal-attachment-viewer').classList.contains('hidden')) {
        closeAttachmentViewer();
        return;
      }
      if (!document.getElementById('modal-card-attachments').classList.contains('hidden')) {
        closeCardAttachmentsModal();
        return;
      }
      closeCellDropdown();
      closeContextMenu();
      document.querySelectorAll('.modal-overlay').forEach(m => m.classList.add('hidden'));
      document.getElementById('more-dropdown').classList.remove('open');
      document.getElementById('board-actions-dropdown').classList.remove('open');
    }
  });

  // Settings panel toggle & close
  const widgetSettingsBtn = document.getElementById('btn-widget-settings');
  if (widgetSettingsBtn) {
    widgetSettingsBtn.addEventListener('click', () => {
      document.getElementById('kanban-settings').classList.toggle('hidden');
    });
  }

  const settingsClose = document.getElementById('settings-close');
  if (settingsClose) {
    settingsClose.addEventListener('click', () => {
      document.getElementById('kanban-settings').classList.add('hidden');
    });
  }
}

// ---- INITIALIZATION ----
async function init() {
  const token = localStorage.getItem('andriu-token');
  if (!token && !window.location.href.includes('login.html')) {
    window.location.href = 'login.html';
    return;
  }

  const savedTheme = localStorage.getItem('andriu-theme');
  if (savedTheme === 'light') {
    document.body.classList.add('light-mode');
    const btnTheme = document.getElementById('btn-theme-toggle');
    if (btnTheme) btnTheme.innerHTML = '<i class="fas fa-sun"></i>';
  }

  try {
    await loadWidgetPreferences();
    await loadBoards();
    const taskLink = getTaskLinkContext();
    if (taskLink.boardId && !state.boards.some((board) => board.id === taskLink.boardId)) {
      try {
        const linkedBoard = await window.api.get(window.api.boardEndpoint(taskLink.boardId));
        state.boards.push(linkedBoard);
      } catch {
        showToast('El tablero del enlace ya no está disponible.', 'info');
      }
    }
    if (taskLink.boardId && state.boards.some((board) => board.id === taskLink.boardId)) {
      state.currentBoardId = taskLink.boardId;
      localStorage.setItem(CURRENT_BOARD_KEY, String(taskLink.boardId));
      renderBoardSelector();
    }
    await loadState();
  } catch (error) {
    console.error('Error loading boards:', error);
    showToast('No se pudieron cargar tus tableros', 'error');
  }
  populateCatalogSelects();
  setupEventListeners();
  setupPersonalizationListeners();
  setupLabelManager();
  setupCoverEditors();
  applyBackground();
  renderAnimationImages();

  switchView(state.currentView, { persist: false });
  const taskLink = getTaskLinkContext();
  if (taskLink.cardId) {
    if (state.tasks.some((task) => task.id === taskLink.cardId)) {
      openTaskDetailModal(taskLink.cardId);
    } else {
      showToast('La tarjeta no existe o no tienes acceso', 'error');
    }
  }
}

document.addEventListener('DOMContentLoaded', init);
