/**
 * ui.js - Sistema de manipulación del DOM y renderizado de vistas
 * 
 * Maneja toda la lógica de renderizado de la interfaz, navegación entre vistas,
 * actualización de componentes en respuesta a cambios de estado, y toda la
 * interacción con el DOM. Integra con todos los demás módulos del sistema.
 */

import { 
    subscribe, 
    getState,
    getStateSlice, 
    setCurrentView, 
    setActiveChat, 
    setActiveGroup,
    toggleSidebar,
    setReplyingTo,
    getAllChats,
    getAllGroups,
    getOnlineFriends,
    getTotalUnreadCount,
    getChatById,
    getGroupById
} from './state.js';

import { sendTextMessage, sendMediaMessage, updateTypingState, replyToMessage, deleteMessage } from './chat.js';
import { isCommand, getCommandSuggestions, getMentionSuggestions } from './commands.js';
import { setFocus, createFocusTrap, enhanceAriaAttributes } from './accessibility.js';
import { emitClick, emitViewChange, emitInputFocus, emitInputBlur } from './hooks.js';
import { updateSettings } from './state.js';
import { configureBots, startBots, stopBots, getBotsStats } from './bots.js';

// Estado de la UI
let uiState = {
    currentModal: null,
    activeTooltip: null,
    dragState: null,
    lastActiveInput: null,
    autoComplete: {
        visible: false,
        suggestions: [],
        selectedIndex: -1
    }
};

// Referencias a elementos DOM importantes
const elements = {
    app: null,
    sidebar: null,
    mainContent: null,
    views: new Map(),
    chatInput: null,
    messageContainer: null,
    notificationContainer: null
};

// Timers para funcionalidades de UI
const uiTimers = {
    typing: null,
    autoSave: null,
    tooltips: new Map()
};

// =========================
// INICIALIZACIÓN DE UI
// =========================

/**
 * Inicializa el sistema de UI
 */
export function initUI() {
    console.log('🎨 Inicializando sistema de UI...');
    
    // Obtener referencias a elementos principales
    cacheElements();
    
    // Configurar navegación
    setupNavigation();
    
    // Configurar interacciones generales
    setupGlobalInteractions();
    
    // Configurar formularios
    setupForms();
    
    // Configurar chat UI
    setupChatInterface();
    
    // Suscribirse a cambios de estado
    subscribeToStateChanges();
    
    // Configurar eventos de teclado
    setupKeyboardShortcuts();
    
    // Renderizar estado inicial
    renderInitialState();
    
    console.log('✅ Sistema de UI inicializado');
}

/**
 * Cachea referencias a elementos DOM importantes
 */
function cacheElements() {
    elements.app = document.getElementById('app');
    elements.sidebar = document.querySelector('.sidebar');
    elements.mainContent = document.querySelector('.main-content');
    elements.notificationContainer = document.getElementById('notifications-container');
    
    // Cachear vistas
    document.querySelectorAll('.view[data-view]').forEach(view => {
        const viewName = view.dataset.view;
        elements.views.set(viewName, view);
    });
    
    // Cachear contenido de vistas
    document.querySelectorAll('.content-view[data-content]').forEach(content => {
        const contentName = content.dataset.content;
        elements.views.set(`content-${contentName}`, content);
    });
}

/**
 * Configura la navegación principal
 */
function setupNavigation() {
    // Navegación del sidebar
    const navItems = document.querySelectorAll('.nav-item[data-view]');
    navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const viewName = item.dataset.view;
            navigateToView(viewName);
            
            // Emit hook para analytics
            emitClick('navigation', viewName);
        });
    });
    
    // Toggle del sidebar
    const sidebarToggle = document.getElementById('sidebar-toggle');
    if (sidebarToggle) {
        sidebarToggle.addEventListener('click', () => {
            toggleSidebar();
            emitClick('sidebar', 'toggle');
        });
    }
    
    // Botón de logout
    const logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', () => {
            showLogoutConfirmation();
        });
    }
    
    // Toggle de tema
    const themeToggle = document.getElementById('theme-toggle');
    if (themeToggle) {
        themeToggle.addEventListener('click', () => {
            toggleTheme();
        });
    }
}

/**
 * Configura interacciones globales
 */
function setupGlobalInteractions() {
    // Click fuera de modales para cerrar
    document.addEventListener('click', (e) => {
        if (e.target.classList.contains('modal-overlay')) {
            closeModal();
        }
    });
    
    // Escape para cerrar modales
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && uiState.currentModal) {
            closeModal();
        }
    });
    
    // Eventos de drag & drop para archivos
    setupDragAndDrop();
    
    // Resize handler
    window.addEventListener('resize', debounce(handleWindowResize, 250));
    
    // Eventos de focus para inputs
    document.addEventListener('focusin', handleInputFocus);
    document.addEventListener('focusout', handleInputBlur);
}

/**
 * Configura formularios principales
 */
function setupForms() {
    // Formulario de login
    const loginForm = document.getElementById('login-form');
    if (loginForm) {
        loginForm.addEventListener('submit', handleLogin);
    }
    
    // Formulario de perfil
    const profileForm = document.getElementById('profile-form');
    if (profileForm) {
        profileForm.addEventListener('submit', handleProfileUpdate);
    }
    
    // Validación en tiempo real
    document.querySelectorAll('input[required], textarea[required]').forEach(input => {
        input.addEventListener('blur', () => validateField(input));
        input.addEventListener('input', () => clearFieldError(input));
    });
}

/**
 * Configura la interfaz de chat
 */
function setupChatInterface() {
    // Input de chat
    elements.chatInput = document.querySelector('.chat-input');
    if (elements.chatInput) {
        elements.chatInput.addEventListener('keydown', handleChatInputKeydown);
        elements.chatInput.addEventListener('input', handleChatInputChange);
        elements.chatInput.addEventListener('paste', handleChatInputPaste);
    }
    
    // Botón de envío
    const sendBtn = document.querySelector('.chat-send-btn');
    if (sendBtn) {
        sendBtn.addEventListener('click', handleSendMessage);
    }
    
    // Botón de adjuntos
    const attachmentBtn = document.querySelector('.chat-attachment-btn');
    if (attachmentBtn) {
        attachmentBtn.addEventListener('click', handleAttachmentClick);
    }
    
    // Input de archivos (oculto)
    const fileInput = createFileInput();
    document.body.appendChild(fileInput);
}

/**
 * Se suscribe a cambios de estado para actualizar UI
 */
function subscribeToStateChanges() {
    subscribe((state, changes) => {
        // Actualizar vista actual
        if (changes['ui.currentView']) {
            updateCurrentView(changes['ui.currentView'].newValue);
        }
        
        // Actualizar chat activo
        if (changes['ui.activeChat']) {
            updateActiveChat(changes['ui.activeChat'].newValue);
        }
        
        // Actualizar grupo activo
        if (changes['ui.activeGroup']) {
            updateActiveGroup(changes['ui.activeGroup'].newValue);
        }
        
        // Actualizar sidebar
        if (changes['ui.sidebarCollapsed']) {
            updateSidebarState(changes['ui.sidebarCollapsed'].newValue);
        }
        
        // Actualizar estado de reply
        if (changes['ui.replyingTo']) {
            updateReplyState(changes['ui.replyingTo'].newValue);
        }
        
        // Actualizar contador de no leídos
        const unreadCount = getTotalUnreadCount();
        updateUnreadCounter(unreadCount);
        
        // Actualizar tema
        if (changes['settings.theme']) {
            applyTheme(changes['settings.theme'].newValue);
        }
    });
    
    // Eventos personalizados del sistema
    document.addEventListener('messageStatusUpdate', handleMessageStatusUpdate);
    document.addEventListener('typingStateChanged', handleTypingStateChanged);
    document.addEventListener('botsStateChanged', handleBotsStateChanged);
    document.addEventListener('clearChatHistory', handleClearChatHistory);
    document.addEventListener('openChat', handleOpenChatEvent);
}

// =========================
// NAVEGACIÓN ENTRE VISTAS
// =========================

/**
 * Navega a una vista específica
 * @param {string} viewName - Nombre de la vista
 */
function navigateToView(viewName) {
    const currentView = getStateSlice('ui.currentView');
    
    if (currentView === viewName) return;
    
    // Emit hook de cambio de vista
    emitViewChange(currentView, viewName);
    
    // Actualizar estado
    setCurrentView(viewName);
    
    // Renderizar vista
    renderView(viewName);
    
    console.log(`📄 Navegando a vista: ${viewName}`);
}

/**
 * Renderiza una vista específica
 * @param {string} viewName - Nombre de la vista
 */
function renderView(viewName) {
    switch (viewName) {
        case 'login':
            renderLoginView();
            break;
        case 'dashboard':
            renderDashboardView();
            break;
        case 'chats':
            renderChatsView();
            break;
        case 'groups':
            renderGroupsView();
            break;
        case 'friends':
            renderFriendsView();
            break;
        case 'profile':
            renderProfileView();
            break;
        case 'tools':
            renderToolsView();
            break;
        case 'about':
            renderAboutView();
            break;
        default:
            console.warn(`Vista desconocida: ${viewName}`);
    }
}

/**
 * Actualiza la vista actual en el DOM
 * @param {string} viewName - Nueva vista activa
 */
function updateCurrentView(viewName) {
    // Ocultar todas las vistas
    elements.views.forEach((view, name) => {
        if (name.startsWith('content-')) return; // Skip content views
        
        if (name === viewName) {
            view.style.display = name === 'login' ? 'grid' : 'grid';
            view.classList.add('active');
        } else {
            view.style.display = 'none';
            view.classList.remove('active');
        }
    });
    
    // Actualizar navegación activa
    document.querySelectorAll('.nav-item').forEach(item => {
        if (item.dataset.view === viewName) {
            item.classList.add('active');
        } else {
            item.classList.remove('active');
        }
    });
    
    // Mostrar/ocultar contenido principal
    if (viewName === 'login') {
        elements.views.get('main')?.style.setProperty('display', 'none');
    } else {
        elements.views.get('main')?.style.setProperty('display', 'grid');
        
        // Actualizar contenido específico
        document.querySelectorAll('.content-view').forEach(content => {
            if (content.dataset.content === viewName) {
                content.classList.add('active');
                content.style.display = 'block';
            } else {
                content.classList.remove('active');
                content.style.display = 'none';
            }
        });
    }
}

// =========================
// RENDERIZADO DE VISTAS ESPECÍFICAS
// =========================

/**
 * Renderiza la vista de login
 */
function renderLoginView() {
    const loginForm = document.getElementById('login-form');
    if (loginForm) {
        const usernameInput = document.getElementById('username');
        if (usernameInput) {
            setFocus(usernameInput, { announce: true });
        }
    }
}

/**
 * Renderiza la vista del dashboard
 */
function renderDashboardView() {
    renderRecentChats();
    renderOnlineFriends();
    renderActivityFeed();
}

/**
 * Renderiza chats recientes en el dashboard
 */
function renderRecentChats() {
    const container = document.getElementById('recent-chats');
    if (!container) return;
    
    const recentChats = getAllChats().slice(0, 5);
    
    container.innerHTML = recentChats.length > 0 
        ? recentChats.map(chat => `
            <div class="list-item" data-chat-id="${chat.id}" role="button" tabindex="0">
                <div class="list-item-avatar">
                    <span class="avatar-text">${getAvatarText(chat.name)}</span>
                </div>
                <div class="list-item-content">
                    <div class="list-item-title">${escapeHtml(chat.name)}</div>
                    <div class="list-item-subtitle">${formatLastMessage(chat.lastMessage)}</div>
                </div>
                <div class="list-item-meta">
                    ${chat.unreadCount > 0 ? `<span class="badge badge-primary">${chat.unreadCount}</span>` : ''}
                    <span class="list-item-time">${formatTime(chat.lastActivity)}</span>
                </div>
            </div>
        `).join('')
        : '<p class="text-muted">No hay chats recientes</p>';
    
    // Añadir event listeners
    container.querySelectorAll('[data-chat-id]').forEach(item => {
        item.addEventListener('click', () => {
            const chatId = item.dataset.chatId;
            openChat(chatId);
        });
    });
}

/**
 * Renderiza amigos en línea en el dashboard
 */
function renderOnlineFriends() {
    const container = document.getElementById('online-friends');
    if (!container) return;
    
    const onlineFriends = getOnlineFriends().slice(0, 8);
    
    container.innerHTML = onlineFriends.length > 0
        ? onlineFriends.map(friend => `
            <div class="list-item" data-user-id="${friend.id}" role="button" tabindex="0">
                <div class="list-item-avatar">
                    <span class="avatar-text">${getAvatarText(friend.displayName)}</span>
                </div>
                <div class="list-item-content">
                    <div class="list-item-title">${escapeHtml(friend.displayName)}</div>
                    <div class="list-item-subtitle">
                        <span class="status-indicator ${friend.status}"></span>
                        ${friend.status}
                    </div>
                </div>
            </div>
        `).join('')
        : '<p class="text-muted">No hay amigos en línea</p>';
}

/**
 * Renderiza feed de actividad en el dashboard
 */
function renderActivityFeed() {
    const container = document.getElementById('activity-feed');
    if (!container) return;
    
    // Generar actividad mock
    const activities = [
        'Nuevo mensaje en Desarrollo - Team 🚀',
        'Alice_Bot se conectó',
        'Bob_Helper compartió un archivo',
        'Nueva mención en Break Time ☕'
    ];
    
    container.innerHTML = activities.map(activity => `
        <div class="activity-item">
            <span class="activity-text">${escapeHtml(activity)}</span>
            <span class="activity-time">${formatTime(new Date().toISOString())}</span>
        </div>
    `).join('');
}

/**
 * Renderiza la vista de chats
 */
function renderChatsView() {
    renderChatsList();
    
    // Renderizar ventana de chat si hay uno activo
    const activeChat = getStateSlice('ui.activeChat');
    if (activeChat) {
        renderChatWindow(activeChat);
    }
}

/**
 * Renderiza la lista de chats
 */
function renderChatsList() {
    const container = document.getElementById('chats-list');
    if (!container) return;
    
    const chats = getAllChats();
    const activeChat = getStateSlice('ui.activeChat');
    
    container.innerHTML = chats.length > 0
        ? chats.map(chat => `
            <div class="list-item ${chat.id === activeChat ? 'active' : ''}" 
                 data-chat-id="${chat.id}" 
                 role="button" 
                 tabindex="0"
                 aria-label="Chat con ${chat.name}">
                <div class="list-item-avatar">
                    <span class="avatar-text">${getAvatarText(chat.name)}</span>
                </div>
                <div class="list-item-content">
                    <div class="list-item-title">${escapeHtml(chat.name)}</div>
                    <div class="list-item-subtitle">${formatLastMessage(chat.lastMessage)}</div>
                </div>
                <div class="list-item-meta">
                    ${chat.unreadCount > 0 ? `<span class="badge badge-primary">${chat.unreadCount}</span>` : ''}
                    <span class="list-item-time">${formatTime(chat.lastActivity)}</span>
                </div>
            </div>
        `).join('')
        : '<div class="empty-state"><p>No hay chats disponibles</p><button class="btn btn-primary" id="create-chat-btn">Crear Chat</button></div>';
    
    // Añadir event listeners
    container.querySelectorAll('[data-chat-id]').forEach(item => {
        item.addEventListener('click', () => {
            const chatId = item.dataset.chatId;
            setActiveChat(chatId);
            emitClick('chat-list', chatId);
        });
        
        // Keyboard navigation
        item.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                item.click();
            }
        });
    });
}

/**
 * Renderiza la ventana de chat activo
 * @param {string} chatId - ID del chat activo
 */
function renderChatWindow(chatId) {
    const container = document.getElementById('chat-window');
    if (!container) return;
    
    const chat = getChatById(chatId);
    if (!chat) {
        container.innerHTML = '<div class="chat-placeholder"><p>Chat no encontrado</p></div>';
        return;
    }
    
    // Estructura de la ventana de chat
    container.innerHTML = `
        <div class="chat-active">
            <div class="chat-header">
                <div class="chat-avatar">
                    <span class="avatar-text">${getAvatarText(chat.name)}</span>
                </div>
                <div class="chat-info">
                    <div class="chat-name">${escapeHtml(chat.name)}</div>
                    <div class="chat-status">
                        <span class="status-indicator online"></span>
                        En línea
                    </div>
                </div>
                <div class="chat-actions">
                    <button class="chat-action-btn" aria-label="Más opciones">⋮</button>
                </div>
            </div>
            
            <div class="chat-messages" id="chat-messages-${chatId}">
                ${renderMessages(chat.messages)}
            </div>
            
            <div class="chat-input-container">
                <div class="reply-bar" id="reply-bar">
                    <div class="reply-bar-content">
                        <div class="reply-bar-author"></div>
                        <div class="reply-bar-text"></div>
                    </div>
                    <button class="reply-bar-close" aria-label="Cancelar respuesta">✕</button>
                </div>
                
                <div class="chat-input-wrapper">
                    <button class="chat-attachment-btn" aria-label="Adjuntar archivo">📎</button>
                    <textarea class="chat-input" 
                              placeholder="Escribe un mensaje..." 
                              rows="1"
                              aria-label="Escribir mensaje"></textarea>
                    <button class="chat-send-btn" aria-label="Enviar mensaje">➤</button>
                </div>
            </div>
        </div>
    `;
    
    // Reconfigurar chat interface para la nueva ventana
    setupChatInterface();
    
    // Scroll al final
    const messagesContainer = document.getElementById(`chat-messages-${chatId}`);
    if (messagesContainer) {
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }
}

/**
 * Renderiza mensajes de un chat
 * @param {Array} messages - Array de mensajes
 * @returns {string} HTML de los mensajes
 */
function renderMessages(messages) {
    if (!messages || messages.length === 0) {
        return '<div class="empty-state"><p>No hay mensajes</p></div>';
    }
    
    return messages.map(message => renderMessage(message)).join('');
}

/**
 * Renderiza un mensaje individual
 * @param {Object} message - Objeto del mensaje
 * @returns {string} HTML del mensaje
 */
function renderMessage(message) {
    const currentUser = getStateSlice('user');
    const isSent = message.senderId === currentUser?.id;
    const messageClass = isSent ? 'sent' : 'received';
    
    let messageHtml = `
        <div class="message ${messageClass} ${message.mentions?.includes(currentUser?.id) ? 'mentioned' : ''}" 
             data-message-id="${message.id}"
             data-sender="${message.senderId}">
    `;
    
    // Avatar (solo para mensajes recibidos)
    if (!isSent) {
        messageHtml += `
            <div class="message-avatar">
                <span class="avatar-text">${getAvatarText(message.senderName)}</span>
            </div>
        `;
    }
    
    messageHtml += '<div class="message-content">';
    
    // Reply si existe
    if (message.replyTo) {
        const replyInfo = findMessageById(message.replyTo);
        if (replyInfo) {
            messageHtml += `
                <div class="message-reply">
                    <div class="reply-author">${escapeHtml(replyInfo.senderName)}</div>
                    <div class="reply-text">${escapeHtml(replyInfo.text.substring(0, 100))}</div>
                </div>
            `;
        }
    }
    
    // Burbuja del mensaje
    messageHtml += `<div class="message-bubble">`;
    
    // Texto del mensaje con menciones formateadas
    if (message.text) {
        messageHtml += `<div class="message-text">${formatMessageText(message.text)}</div>`;
    }
    
    // Media attachments
    if (message.attachments && message.attachments.length > 0) {
        messageHtml += renderMessageAttachments(message.attachments);
    }
    
    // Link previews
    if (message.linkPreviews && message.linkPreviews.length > 0) {
        messageHtml += renderMessageLinkPreviews(message.linkPreviews);
    }
    
    messageHtml += `</div>`; // Close message-bubble
    
    // Metadata del mensaje
    messageHtml += `
        <div class="message-meta">
            <span class="message-time">${formatTime(message.timestamp)}</span>
            ${isSent ? renderMessageStatus(message.status) : ''}
        </div>
    `;
    
    messageHtml += `</div></div>`; // Close message-content and message
    
    return messageHtml;
}

/**
 * Renderiza adjuntos de mensaje
 * @param {Array} attachments - Array de adjuntos
 * @returns {string} HTML de los adjuntos
 */
function renderMessageAttachments(attachments) {
    return attachments.map(attachment => {
        switch (attachment.type) {
            case 'image':
                return `
                    <div class="message-media">
                        <img src="${attachment.thumbnailUrl || attachment.url}" 
                             alt="${escapeHtml(attachment.filename)}"
                             class="media-image"
                             loading="lazy" />
                    </div>
                `;
            case 'video':
                return `
                    <div class="message-media">
                        <video src="${attachment.url}" 
                               poster="${attachment.thumbnailUrl}"
                               class="media-video" 
                               controls>
                            Tu navegador no soporta video.
                        </video>
                    </div>
                `;
            case 'audio':
                return `
                    <div class="message-media">
                        <audio src="${attachment.url}" class="media-audio" controls>
                            Tu navegador no soporta audio.
                        </audio>
                        <div class="media-info">${escapeHtml(attachment.filename)}</div>
                    </div>
                `;
            default:
                return `
                    <div class="message-file">
                        <div class="file-icon">📄</div>
                        <div class="file-info">
                            <div class="file-name">${escapeHtml(attachment.filename)}</div>
                            <div class="file-size">${formatFileSize(attachment.size)}</div>
                        </div>
                        <button class="file-download" data-url="${attachment.downloadUrl}">⬇</button>
                    </div>
                `;
        }
    }).join('');
}

/**
 * Renderiza previews de enlaces
 * @param {Array} previews - Array de previews
 * @returns {string} HTML de los previews
 */
function renderMessageLinkPreviews(previews) {
    return previews.map(preview => `
        <div class="link-preview" data-url="${escapeHtml(preview.url)}">
            ${preview.image ? `<img src="${preview.image}" alt="" class="preview-image" loading="lazy">` : ''}
            <div class="preview-content">
                <div class="preview-title">${escapeHtml(preview.title)}</div>
                <div class="preview-description">${escapeHtml(preview.description)}</div>
                <a href="${escapeHtml(preview.url)}" class="preview-url" target="_blank" rel="noopener noreferrer">
                    ${escapeHtml(preview.domain)}
                </a>
            </div>
        </div>
    `).join('');
}

/**
 * Renderiza el estado de un mensaje
 * @param {string} status - Estado del mensaje
 * @returns {string} HTML del estado
 */
function renderMessageStatus(status) {
    const icons = {
        sending: '⏳',
        sent: '✓',
        delivered: '✓✓',
        read: '✓✓',
        failed: '❌'
    };
    
    return `
        <span class="message-status">
            <span class="status-icon status-${status}" title="${status}">${icons[status] || '?'}</span>
        </span>
    `;
}

// =========================
// OTRAS VISTAS
// =========================

/**
 * Renderiza la vista de grupos
 */
function renderGroupsView() {
    const container = document.getElementById('groups-list');
    if (!container) return;
    
    const groups = getAllGroups();
    
    container.innerHTML = groups.length > 0
        ? groups.map(group => `
            <div class="list-item" data-group-id="${group.id}" role="button" tabindex="0">
                <div class="list-item-avatar">
                    <span class="avatar-text">${getAvatarText(group.name)}</span>
                </div>
                <div class="list-item-content">
                    <div class="list-item-title">${escapeHtml(group.name)}</div>
                    <div class="list-item-subtitle">${group.participants.length} miembros</div>
                </div>
                <div class="list-item-meta">
                    ${group.unreadCount > 0 ? `<span class="badge badge-primary">${group.unreadCount}</span>` : ''}
                    <span class="list-item-time">${formatTime(group.lastActivity)}</span>
                </div>
            </div>
        `).join('')
        : '<div class="empty-state"><p>No hay grupos disponibles</p></div>';
    
    // Event listeners
    container.querySelectorAll('[data-group-id]').forEach(item => {
        item.addEventListener('click', () => {
            const groupId = item.dataset.groupId;
            setActiveGroup(groupId);
        });
    });
}

/**
 * Renderiza la vista de amigos
 */
function renderFriendsView() {
    const container = document.getElementById('friends-grid');
    if (!container) return;
    
    const friends = getStateSlice('friends');
    const friendsList = friends ? Array.from(friends.values()) : [];
    
    container.innerHTML = friendsList.length > 0
        ? friendsList.map(friend => `
            <div class="card friend-card" data-user-id="${friend.id}">
                <div class="card-body">
                    <div class="friend-avatar">
                        <span class="avatar-text">${getAvatarText(friend.displayName)}</span>
                        <span class="status-indicator ${friend.status}"></span>
                    </div>
                    <h3 class="friend-name">${escapeHtml(friend.displayName)}</h3>
                    <p class="friend-username">@${escapeHtml(friend.username)}</p>
                    <p class="friend-bio">${escapeHtml(friend.bio || 'Sin biografía')}</p>
                    <div class="friend-actions">
                        <button class="btn btn-primary btn-sm" data-action="message">Mensaje</button>
                        <button class="btn btn-secondary btn-sm" data-action="profile">Ver Perfil</button>
                    </div>
                </div>
            </div>
        `).join('')
        : '<div class="empty-state"><p>No hay amigos agregados</p></div>';
}

/**
 * Renderiza la vista de perfil
 */
function renderProfileView() {
    const user = getStateSlice('user');
    if (!user) return;
    
    // Poblar formulario con datos actuales
    const form = document.getElementById('profile-form');
    if (form) {
        form.username.value = user.username || '';
        form.displayname.value = user.displayName || '';
        form.status.value = user.status || 'online';
        form.bio.value = user.bio || '';
        form.public.checked = user.isPublic || false;
    }
    
    // Actualizar avatar
    const avatar = document.getElementById('profile-avatar');
    if (avatar) {
        const avatarText = avatar.querySelector('.avatar-text');
        if (avatarText) {
            avatarText.textContent = getAvatarText(user.displayName || user.username);
        }
    }
}

/**
 * Renderiza la vista de herramientas
 */
function renderToolsView() {
    updateBotsControlPanel();
    updateStorageInfoPanel();
}

/**
 * Actualiza el panel de control de bots
 */
function updateBotsControlPanel() {
    const stats = getBotsStats();
    
    // Estado de los bots
    const statusIndicator = document.querySelector('.status-indicator');
    const statusText = document.querySelector('.status-text');
    
    if (statusIndicator && statusText) {
        if (stats.config.active) {
            statusIndicator.className = 'status-indicator online';
            statusText.textContent = `${stats.activeBots} Bots Activos`;
        } else {
            statusIndicator.className = 'status-indicator offline';
            statusText.textContent = 'Bots Detenidos';
        }
    }
    
    // Controles
    const startBtn = document.getElementById('start-bots-btn');
    const stopBtn = document.getElementById('stop-bots-btn');
    
    if (startBtn && stopBtn) {
        startBtn.disabled = stats.config.active;
        stopBtn.disabled = !stats.config.active;
    }
    
    // Configuración
    const frequencySlider = document.getElementById('bot-frequency');
    const frequencyValue = document.getElementById('bot-frequency-value');
    const activitySelect = document.getElementById('bot-activity');
    
    if (frequencySlider && frequencyValue) {
        frequencySlider.value = stats.config.frequency;
        frequencyValue.textContent = `${stats.config.frequency}s`;
    }
    
    if (activitySelect) {
        activitySelect.value = stats.config.activity;
    }
}

/**
 * Actualiza el panel de información de almacenamiento
 */
function updateStorageInfoPanel() {
    const container = document.getElementById('storage-info');
    if (!container) return;
    
    // Mock storage stats
    const stats = {
        used: '2.3 MB',
        available: '7.7 MB',
        total: '10 MB',
        chats: 15,
        messages: 234
    };
    
    container.innerHTML = `
        <div class="storage-stat">
            <strong>Usado:</strong> ${stats.used} de ${stats.total}
        </div>
        <div class="storage-stat">
            <strong>Chats:</strong> ${stats.chats}
        </div>
        <div class="storage-stat">
            <strong>Mensajes:</strong> ${stats.messages}
        </div>
        <div class="progress">
            <div class="progress-bar" style="width: 23%"></div>
        </div>
    `;
}

/**
 * Renderiza la vista de información
 */
function renderAboutView() {
    // Esta vista es principalmente estática, no necesita renderizado dinámico
    console.log('ℹ️ Vista de información mostrada');
}

// =========================
// MANEJADORES DE EVENTOS
// =========================

/**
 * Maneja el login de usuario
 * @param {Event} e - Evento del formulario
 */
async function handleLogin(e) {
    e.preventDefault();
    
    const formData = new FormData(e.target);
    const credentials = {
        username: formData.get('username'),
        password: formData.get('password')
    };
    
    // Simular validación
    if (!credentials.username || !credentials.password) {
        showFormError('Todos los campos son requeridos');
        return;
    }
    
    try {
        // Mostrar loading
        const submitBtn = e.target.querySelector('button[type="submit"]');
        const originalText = submitBtn.textContent;
        submitBtn.textContent = 'Iniciando sesión...';
        submitBtn.disabled = true;
        
        // Simular delay de autenticación
        await new Promise(resolve => setTimeout(resolve, 1000));
        
        // Login exitoso - el estado se maneja en main.js
        const { loginUser } = await import('./state.js');
        loginUser({
            username: credentials.username,
            displayName: credentials.username,
            bio: 'Usuario del sistema de chat',
            isPublic: true
        });
        
        console.log('✅ Login exitoso');
        
    } catch (error) {
        console.error('Error en login:', error);
        showFormError('Error de autenticación');
        
        // Restaurar botón
        const submitBtn = e.target.querySelector('button[type="submit"]');
        submitBtn.textContent = originalText;
        submitBtn.disabled = false;
    }
}

/**
 * Maneja la actualización del perfil
 * @param {Event} e - Evento del formulario
 */
async function handleProfileUpdate(e) {
    e.preventDefault();
    
    const formData = new FormData(e.target);
    const profileData = {
        username: formData.get('username'),
        displayName: formData.get('displayname'),
        status: formData.get('status'),
        bio: formData.get('bio'),
        isPublic: formData.has('public')
    };
    
    try {
        // Actualizar estado del usuario
        const { updateState } = await import('./state.js');
        updateState({
            'user.displayName': profileData.displayName,
            'user.status': profileData.status,
            'user.bio': profileData.bio,
            'user.isPublic': profileData.isPublic
        });
        
        // Mostrar confirmación
        showSuccessMessage('Perfil actualizado correctamente');
        
    } catch (error) {
        console.error('Error actualizando perfil:', error);
        showFormError('Error al actualizar perfil');
    }
}

/**
 * Maneja input en el chat
 * @param {Event} e - Evento de teclado
 */
function handleChatInputKeydown(e) {
    const input = e.target;
    const chatId = getStateSlice('ui.activeChat') || getStateSlice('ui.activeGroup');
    
    if (!chatId) return;
    
    // Enter sin Shift = enviar mensaje
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSendMessage();
        return;
    }
    
    // Escape = cancelar reply
    if (e.key === 'Escape') {
        const replyBar = document.getElementById('reply-bar');
        if (replyBar && replyBar.classList.contains('active')) {
            setReplyingTo(null);
        }
        return;
    }
    
    // Tab = autocompletado
    if (e.key === 'Tab' && uiState.autoComplete.visible) {
        e.preventDefault();
        handleAutoCompleteSelection();
        return;
    }
    
    // Flechas = navegación de autocompletado
    if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && uiState.autoComplete.visible) {
        e.preventDefault();
        navigateAutoComplete(e.key === 'ArrowUp' ? -1 : 1);
        return;
    }
}

/**
 * Maneja cambios en el input de chat
 * @param {Event} e - Evento de input
 */
function handleChatInputChange(e) {
    const input = e.target;
    const value = input.value;
    const chatId = getStateSlice('ui.activeChat') || getStateSlice('ui.activeGroup');
    
    if (!chatId) return;
    
    // Ajustar altura del textarea
    adjustTextareaHeight(input);
    
    // Actualizar estado de escritura
    updateTypingIndicator(value.length > 0, chatId);
    
    // Manejar autocompletado
    handleAutoComplete(value, input);
    
    // Actualizar estado del botón enviar
    updateSendButtonState(value.trim().length > 0);
}

/**
 * Maneja paste en el input de chat
 * @param {Event} e - Evento de paste
 */
async function handleChatInputPaste(e) {
    const items = e.clipboardData?.items;
    if (!items) return;
    
    const files = [];
    
    // Buscar archivos en el clipboard
    for (let item of items) {
        if (item.kind === 'file') {
            const file = item.getAsFile();
            if (file) {
                files.push(file);
            }
        }
    }
    
    if (files.length > 0) {
        e.preventDefault();
        await handleFileUpload(files);
    }
}

/**
 * Maneja el envío de mensajes
 */
async function handleSendMessage() {
    const input = elements.chatInput;
    if (!input) return;
    
    const text = input.value.trim();
    if (!text) return;
    
    const chatId = getStateSlice('ui.activeChat') || getStateSlice('ui.activeGroup');
    if (!chatId) return;
    
    try {
        // Limpiar input inmediatamente
        input.value = '';
        adjustTextareaHeight(input);
        updateSendButtonState(false);
        
        // Enviar mensaje
        await sendTextMessage(text);
        
        // Scroll al final del chat
        scrollChatToBottom();
        
    } catch (error) {
        console.error('Error enviando mensaje:', error);
        showErrorMessage('Error enviando mensaje');
        
        // Restaurar texto en caso de error
        input.value = text;
        updateSendButtonState(true);
    }
}

// =========================
// UTILIDADES DE UI
// =========================

/**
 * Actualiza el indicador de escritura
 * @param {boolean} isTyping - Si está escribiendo
 * @param {string} chatId - ID del chat
 */
function updateTypingIndicator(isTyping, chatId) {
    // Limpiar timer anterior
    if (uiTimers.typing) {
        clearTimeout(uiTimers.typing);
    }
    
    // Actualizar estado
    updateTypingState(chatId, isTyping);
    
    // Si está escribiendo, programar limpieza automática
    if (isTyping) {
        uiTimers.typing = setTimeout(() => {
            updateTypingState(chatId, false);
        }, 3000);
    }
}

/**
 * Ajusta la altura de un textarea automáticamente
 * @param {HTMLElement} textarea - Elemento textarea
 */
function adjustTextareaHeight(textarea) {
    textarea.style.height = 'auto';
    const newHeight = Math.min(textarea.scrollHeight, 120); // Max 120px
    textarea.style.height = newHeight + 'px';
}

/**
 * Actualiza el estado del botón de enviar
 * @param {boolean} enabled - Si debe estar habilitado
 */
function updateSendButtonState(enabled) {
    const sendBtn = document.querySelector('.chat-send-btn');
    if (sendBtn) {
        sendBtn.disabled = !enabled;
    }
}

/**
 * Hace scroll al final del chat activo
 */
function scrollChatToBottom() {
    const messagesContainer = document.querySelector('.chat-messages');
    if (messagesContainer) {
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }
}

/**
 * Abre un chat específico
 * @param {string} chatId - ID del chat
 */
function openChat(chatId) {
    // Navegar a vista de chats si no estamos ahí
    const currentView = getStateSlice('ui.currentView');
    if (currentView !== 'chats') {
        navigateToView('chats');
    }
    
    // Establecer chat activo
    setActiveChat(chatId);
}

/**
 * Obtiene texto para avatar basado en nombre
 * @param {string} name - Nombre
 * @returns {string} Texto del avatar
 */
function getAvatarText(name) {
    if (!name) return '?';
    
    const words = name.split(' ');
    if (words.length >= 2) {
        return (words[0][0] + words[1][0]).toUpperCase();
    }
    return name.substring(0, 2).toUpperCase();
}

/**
 * Formatea el texto de un mensaje con menciones
 * @param {string} text - Texto original
 * @returns {string} Texto formateado
 */
function formatMessageText(text) {
    // Escapar HTML
    let formatted = escapeHtml(text);
    
    // Formatear menciones
    formatted = formatted.replace(/@(\w+)/g, '<span class="mention">@$1</span>');
    
    // Formatear enlaces (básico)
    formatted = formatted.replace(
        /(https?:\/\/[^\s]+)/g, 
        '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>'
    );
    
    return formatted;
}

/**
 * Formatea el último mensaje para mostrar en listas
 * @param {Object} message - Último mensaje
 * @returns {string} Texto formateado
 */
function formatLastMessage(message) {
    if (!message) return 'Sin mensajes';
    
    if (message.type === 'image') return '📷 Imagen';
    if (message.type === 'video') return '🎥 Video';
    if (message.type === 'audio') return '🎵 Audio';
    if (message.type === 'file') return '📎 Archivo';
    
    const text = message.text || '';
    return text.length > 50 ? text.substring(0, 50) + '...' : text;
}

/**
 * Formatea tiempo relativo
 * @param {string} timestamp - Timestamp ISO
 * @returns {string} Tiempo formateado
 */
function formatTime(timestamp) {
    if (!timestamp) return '';
    
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now - date;
    
    // Menos de 1 minuto
    if (diff < 60000) return 'ahora';
    
    // Menos de 1 hora
    if (diff < 3600000) {
        const minutes = Math.floor(diff / 60000);
        return `${minutes}m`;
    }
    
    // Menos de 24 horas
    if (diff < 86400000) {
        const hours = Math.floor(diff / 3600000);
        return `${hours}h`;
    }
    
    // Más de 24 horas
    return date.toLocaleDateString();
}

/**
 * Formatea tamaño de archivo
 * @param {number} bytes - Tamaño en bytes
 * @returns {string} Tamaño formateado
 */
function formatFileSize(bytes) {
    if (bytes === 0) return '0 B';
    
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

/**
 * Escapa HTML para prevenir XSS
 * @param {string} text - Texto a escapar
 * @returns {string} Texto escapado
 */
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

/**
 * Debounce function para optimizar eventos
 * @param {Function} func - Función a ejecutar
 * @param {number} wait - Tiempo de espera
 * @returns {Function} Función debounced
 */
function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

// =========================
// FUNCIONES ADICIONALES Y EVENTOS
// =========================

/**
 * Renderiza el estado inicial de la aplicación
 */
function renderInitialState() {
    const user = getStateSlice('user');
    const currentView = getStateSlice('ui.currentView');
    
    if (user && user.isLoggedIn) {
        updateCurrentView(currentView || 'dashboard');
        renderView(currentView || 'dashboard');
    } else {
        updateCurrentView('login');
    }
    
    // Aplicar tema inicial
    const theme = getStateSlice('settings.theme') || 'light';
    applyTheme(theme);
}

/**
 * Configura drag & drop para archivos
 */
function setupDragAndDrop() {
    document.addEventListener('dragover', (e) => {
        e.preventDefault();
    });
    
    document.addEventListener('drop', async (e) => {
        e.preventDefault();
        
        const files = Array.from(e.dataTransfer.files);
        if (files.length > 0) {
            await handleFileUpload(files);
        }
    });
}

/**
 * Maneja la subida de archivos
 * @param {Array} files - Archivos a subir
 */
async function handleFileUpload(files) {
    const chatId = getStateSlice('ui.activeChat') || getStateSlice('ui.activeGroup');
    if (!chatId) {
        showErrorMessage('No hay chat activo');
        return;
    }
    
    try {
        await sendMediaMessage(files);
        scrollChatToBottom();
    } catch (error) {
        console.error('Error subiendo archivos:', error);
        showErrorMessage('Error subiendo archivos');
    }
}

/**
 * Crea input oculto para selección de archivos
 */
function createFileInput() {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.style.display = 'none';
    input.addEventListener('change', async (e) => {
        const files = Array.from(e.target.files);
        if (files.length > 0) {
            await handleFileUpload(files);
        }
        e.target.value = ''; // Limpiar para permitir seleccionar el mismo archivo
    });
    return input;
}

/**
 * Maneja click en botón de adjuntos
 */
function handleAttachmentClick() {
    const fileInput = document.querySelector('input[type="file"]');
    if (fileInput) {
        fileInput.click();
    }
}

/**
 * Configura shortcuts de teclado globales
 */
function setupKeyboardShortcuts() {
    document.addEventListener('keydown', (e) => {
        // Ctrl/Cmd + K = buscar (futuro)
        if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
            e.preventDefault();
            console.log('Búsqueda no implementada aún');
        }
    });
}

/**
 * Muestra confirmación de logout
 */
function showLogoutConfirmation() {
    if (confirm('¿Estás seguro de que quieres cerrar sesión?')) {
        const { logoutUser } = import('./state.js').then(module => {
            module.logoutUser();
        });
    }
}

/**
 * Alterna el tema de la aplicación
 */
function toggleTheme() {
    const currentTheme = getStateSlice('settings.theme') || 'light';
    const newTheme = currentTheme === 'light' ? 'dark' : 'light';
    
    updateSettings('theme', newTheme);
    applyTheme(newTheme);
}

/**
 * Aplica un tema específico
 * @param {string} theme - Tema a aplicar
 */
function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    
    // Actualizar icono del toggle
    const themeIcon = document.querySelector('.theme-icon');
    if (themeIcon) {
        // El CSS ya maneja el cambio de icono
    }
}

/**
 * Maneja redimensión de ventana
 */
function handleWindowResize() {
    // Actualizar estado de móvil
    const isMobile = window.innerWidth <= 768;
    const currentMobile = getStateSlice('ui.isMobile');
    
    if (isMobile !== currentMobile) {
        updateState({
            'ui.isMobile': isMobile,
            'ui.sidebarCollapsed': isMobile
        });
    }
}

/**
 * Maneja focus en inputs para analytics
 * @param {Event} e - Evento de focus
 */
function handleInputFocus(e) {
    if (e.target.matches('input, textarea, select')) {
        uiState.lastActiveInput = {
            element: e.target,
            focusTime: Date.now()
        };
        
        emitInputFocus(e.target.id || e.target.className, e.target.type);
    }
}

/**
 * Maneja blur en inputs para analytics
 * @param {Event} e - Evento de blur
 */
function handleInputBlur(e) {
    if (uiState.lastActiveInput && uiState.lastActiveInput.element === e.target) {
        const duration = Date.now() - uiState.lastActiveInput.focusTime;
        emitInputBlur(e.target.id || e.target.className, e.target.type, duration);
        uiState.lastActiveInput = null;
    }
}

// =========================
// MANEJADORES DE EVENTOS DE ESTADO
// =========================

/**
 * Actualiza el estado del chat activo
 * @param {string} chatId - ID del nuevo chat activo
 */
function updateActiveChat(chatId) {
    if (chatId) {
        renderChatWindow(chatId);
        // Enfocar input de chat
        setTimeout(() => {
            const chatInput = document.querySelector('.chat-input');
            if (chatInput) {
                setFocus(chatInput);
            }
        }, 100);
    }
}

/**
 * Actualiza el estado del grupo activo
 * @param {string} groupId - ID del nuevo grupo activo
 */
function updateActiveGroup(groupId) {
    if (groupId) {
        // Similar al chat pero para grupos
        console.log('Grupo activo:', groupId);
    }
}

/**
 * Actualiza el estado del sidebar
 * @param {boolean} collapsed - Si está colapsado
 */
function updateSidebarState(collapsed) {
    const sidebar = elements.sidebar;
    if (sidebar) {
        if (collapsed) {
            sidebar.classList.add('collapsed');
        } else {
            sidebar.classList.remove('collapsed');
        }
    }
}

/**
 * Actualiza el estado de reply
 * @param {string} messageId - ID del mensaje al que se responde
 */
function updateReplyState(messageId) {
    const replyBar = document.getElementById('reply-bar');
    if (!replyBar) return;
    
    if (messageId) {
        // Mostrar barra de reply
        const messageInfo = findMessageById(messageId);
        if (messageInfo) {
            replyBar.querySelector('.reply-bar-author').textContent = messageInfo.senderName;
            replyBar.querySelector('.reply-bar-text').textContent = messageInfo.text;
            replyBar.classList.add('active');
        }
    } else {
        // Ocultar barra de reply
        replyBar.classList.remove('active');
    }
}

/**
 * Actualiza el contador de mensajes no leídos
 * @param {number} count - Número de mensajes no leídos
 */
function updateUnreadCounter(count) {
    // Actualizar favicon o título si hay mensajes no leídos
    if (count > 0) {
        document.title = `(${count}) SoTraVil Chat`;
    } else {
        document.title = 'SoTraVil Chat';
    }
}

/**
 * Busca un mensaje por ID en todos los chats
 * @param {string} messageId - ID del mensaje
 * @returns {Object|null} Mensaje encontrado
 */
function findMessageById(messageId) {
    const chats = getAllChats();
    const groups = getAllGroups();
    
    for (const chat of [...chats, ...groups]) {
        const message = chat.messages?.find(msg => msg.id === messageId);
        if (message) return message;
    }
    
    return null;
}

/**
 * Muestra mensaje de error
 * @param {string} message - Mensaje de error
 */
function showErrorMessage(message) {
    // Usar sistema de notificaciones
    const { notifyError } = import('./notifications.js').then(module => {
        module.notifyError('Error', message);
    });
}

/**
 * Muestra mensaje de éxito
 * @param {string} message - Mensaje de éxito
 */
function showSuccessMessage(message) {
    const { notifySuccess } = import('./notifications.js').then(module => {
        module.notifySuccess('Éxito', message);
    });
}

/**
 * Muestra error en formulario
 * @param {string} message - Mensaje de error
 */
function showFormError(message) {
    // Crear o actualizar elemento de error
    let errorElement = document.querySelector('.form-error');
    if (!errorElement) {
        errorElement = document.createElement('div');
        errorElement.className = 'form-error alert alert-danger';
        const form = document.querySelector('form');
        if (form) {
            form.insertBefore(errorElement, form.firstChild);
        }
    }
    
    errorElement.textContent = message;
    errorElement.style.display = 'block';
    
    // Ocultar después de 5 segundos
    setTimeout(() => {
        errorElement.style.display = 'none';
    }, 5000);
}

/**
 * Valida un campo de formulario
 * @param {HTMLElement} field - Campo a validar
 */
function validateField(field) {
    const value = field.value.trim();
    const required = field.hasAttribute('required');
    
    if (required && !value) {
        field.classList.add('is-invalid');
        showFieldError(field, 'Este campo es requerido');
        return false;
    }
    
    field.classList.remove('is-invalid');
    clearFieldError(field);
    return true;
}

/**
 * Muestra error en un campo específico
 * @param {HTMLElement} field - Campo con error
 * @param {string} message - Mensaje de error
 */
function showFieldError(field, message) {
    let errorElement = field.parentNode.querySelector('.field-error');
    if (!errorElement) {
        errorElement = document.createElement('div');
        errorElement.className = 'field-error';
        field.parentNode.appendChild(errorElement);
    }
    
    errorElement.textContent = message;
    errorElement.style.display = 'block';
}

/**
 * Limpia error de un campo
 * @param {HTMLElement} field - Campo a limpiar
 */
function clearFieldError(field) {
    const errorElement = field.parentNode.querySelector('.field-error');
    if (errorElement) {
        errorElement.style.display = 'none';
    }
}

// Exportar funciones principales
export { 
    navigateToView,
    openChat,
    showErrorMessage,
    showSuccessMessage
};

console.log('Módulo ui.js cargado correctamente');