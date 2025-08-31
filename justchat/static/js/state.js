/**
 * state.js - Estado global de la aplicación
 * 
 * Gestiona el estado centralizado usando un patrón similar a Redux pero simplificado.
 * Incluye estado de usuario, chats, grupos, amigos, configuraciones y notificaciones.
 * Proporciona suscripciones reactivas para actualizar la UI cuando cambia el estado.
 */

// Estado global de la aplicación
let appState = {
    // Usuario actual
    user: {
        id: null,
        username: '',
        displayName: '',
        avatar: '',
        status: 'offline', // online, away, busy, offline
        bio: '',
        isPublic: false,
        isLoggedIn: false,
        lastSeen: null
    },
    
    // Configuración de la aplicación
    settings: {
        theme: 'light', // light, dark, auto
        notifications: {
            enabled: true,
            sound: true,
            desktop: false, // No disponible en esta implementación
            mentionOverride: true // Override mute para menciones
        },
        chat: {
            enterToSend: true,
            showTimestamps: true,
            showAvatars: true,
            fontSize: 'medium' // small, medium, large
        },
        privacy: {
            showOnlineStatus: true,
            showLastSeen: true,
            allowDirectMessages: true
        }
    },
    
    // Chats privados
    chats: new Map(),
    
    // Grupos
    groups: new Map(),
    
    // Lista de amigos
    friends: new Map(),
    
    // Usuarios conocidos (cache)
    users: new Map(),
    
    // Estado de mutes por chat/grupo
    mutes: new Map(),
    
    // UI State
    ui: {
        currentView: 'login', // login, dashboard, chats, groups, friends, profile, tools, about
        activeChat: null, // ID del chat activo
        activeGroup: null, // ID del grupo activo
        sidebarCollapsed: false,
        isMobile: false,
        modalOpen: null, // ID del modal abierto
        replyingTo: null, // Mensaje al que se está respondiendo
        typingUsers: new Set() // Usuarios que están escribiendo
    },
    
    // Notificaciones activas
    notifications: new Map(),
    
    // Estado de los bots
    bots: {
        active: false,
        frequency: 15, // segundos
        activity: 'medium', // low, medium, high
        lastActivity: null
    },
    
    // Historial de comandos
    commandHistory: [],
    
    // Cache de previews de enlaces
    linkPreviews: new Map()
};

// Suscriptores al cambio de estado
const stateSubscribers = new Set();

// Función para suscribirse a cambios de estado
export function subscribe(callback) {
    stateSubscribers.add(callback);
    
    // Retornar función para desuscribirse
    return () => {
        stateSubscribers.delete(callback);
    };
}

// Notificar a todos los suscriptores sobre cambios de estado
function notifyStateChange(changes = {}) {
    stateSubscribers.forEach(callback => {
        try {
            callback(appState, changes);
        } catch (error) {
            console.error('Error in state subscriber:', error);
        }
    });
}

// Obtener estado completo (solo lectura)
export function getState() {
    // Retornar una copia profunda para evitar mutaciones accidentales
    return JSON.parse(JSON.stringify(appState));
}

// Obtener parte específica del estado
export function getStateSlice(path) {
    const keys = path.split('.');
    let current = appState;
    
    for (const key of keys) {
        if (current && typeof current === 'object' && key in current) {
            current = current[key];
        } else {
            return undefined;
        }
    }
    
    return current;
}

// Actualizar estado de forma inmutable
export function updateState(updates) {
    const previousState = { ...appState };
    const changes = {};
    
    // Aplicar actualizaciones de forma profunda
    for (const [path, value] of Object.entries(updates)) {
        const keys = path.split('.');
        const lastKey = keys.pop();
        let current = appState;
        
        // Navegar hasta el objeto padre
        for (const key of keys) {
            if (!current[key] || typeof current[key] !== 'object') {
                current[key] = {};
            }
            current = current[key];
        }
        
        // Establecer el valor y registrar el cambio
        const oldValue = current[lastKey];
        current[lastKey] = value;
        changes[path] = { oldValue, newValue: value };
    }
    
    // Notificar cambios
    notifyStateChange(changes);
    
    return appState;
}

// =========================
// ACCIONES ESPECÍFICAS
// =========================

// Autenticación
export function loginUser(userData) {
    const user = {
        id: userData.id || `user_${Date.now()}`,
        username: userData.username,
        displayName: userData.displayName || userData.username,
        avatar: userData.avatar || '',
        status: 'online',
        bio: userData.bio || '',
        isPublic: userData.isPublic || false,
        isLoggedIn: true,
        lastSeen: new Date().toISOString()
    };
    
    updateState({
        'user': user,
        'ui.currentView': 'dashboard'
    });
    
    console.log('Usuario conectado:', user.username);
    return user;
}

export function logoutUser() {
    updateState({
        'user.isLoggedIn': false,
        'user.status': 'offline',
        'ui.currentView': 'login',
        'ui.activeChat': null,
        'ui.activeGroup': null
    });
    
    console.log('Usuario desconectado');
}

export function updateUserStatus(status) {
    updateState({
        'user.status': status,
        'user.lastSeen': new Date().toISOString()
    });
}

// Gestión de chats
export function addChat(chatData) {
    const chat = {
        id: chatData.id || `chat_${Date.now()}`,
        type: 'private',
        participants: chatData.participants || [],
        name: chatData.name || '',
        avatar: chatData.avatar || '',
        lastMessage: null,
        lastActivity: new Date().toISOString(),
        unreadCount: 0,
        messages: [],
        isTyping: false,
        createdAt: chatData.createdAt || new Date().toISOString()
    };
    
    appState.chats.set(chat.id, chat);
    notifyStateChange({ chats: { action: 'add', data: chat } });
    
    return chat;
}

export function addMessage(chatId, messageData) {
    const chat = appState.chats.get(chatId);
    if (!chat) {
        console.warn(`Chat ${chatId} no encontrado`);
        return null;
    }
    
    const message = {
        id: messageData.id || `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        chatId,
        senderId: messageData.senderId,
        senderName: messageData.senderName || 'Unknown',
        text: messageData.text || '',
        type: messageData.type || 'text', // text, image, video, file, system
        timestamp: messageData.timestamp || new Date().toISOString(),
        status: messageData.status || 'sent', // sending, sent, delivered, read
        replyTo: messageData.replyTo || null,
        mentions: messageData.mentions || [],
        attachments: messageData.attachments || [],
        reactions: new Map(),
        isEdited: false,
        editedAt: null
    };
    
    // Añadir mensaje al chat
    chat.messages.push(message);
    chat.lastMessage = message;
    chat.lastActivity = message.timestamp;
    
    // Si el mensaje no es del usuario actual, incrementar contador de no leídos
    if (messageData.senderId !== appState.user.id && chatId !== appState.ui.activeChat) {
        chat.unreadCount++;
    }
    
    // Limitar historial de mensajes para rendimiento
    if (chat.messages.length > 500) {
        chat.messages = chat.messages.slice(-400);
    }
    
    notifyStateChange({ 
        chats: { action: 'messageAdded', chatId, message },
        [`chats.${chatId}.lastMessage`]: { oldValue: null, newValue: message }
    });
    
    return message;
}

export function markChatAsRead(chatId) {
    const chat = appState.chats.get(chatId);
    if (!chat) return;
    
    const oldUnreadCount = chat.unreadCount;
    chat.unreadCount = 0;
    
    // Marcar mensajes como leídos
    chat.messages.forEach(message => {
        if (message.senderId !== appState.user.id && message.status !== 'read') {
            message.status = 'read';
        }
    });
    
    if (oldUnreadCount > 0) {
        notifyStateChange({ 
            chats: { action: 'markAsRead', chatId, oldUnreadCount }
        });
    }
}

// Gestión de grupos
export function addGroup(groupData) {
    const group = {
        id: groupData.id || `group_${Date.now()}`,
        type: 'group',
        name: groupData.name || 'Nuevo Grupo',
        description: groupData.description || '',
        avatar: groupData.avatar || '',
        participants: groupData.participants || [],
        admins: groupData.admins || [appState.user.id],
        owner: groupData.owner || appState.user.id,
        lastMessage: null,
        lastActivity: new Date().toISOString(),
        unreadCount: 0,
        messages: [],
        settings: {
            allowAllPost: true,
            allowAllInvite: false,
            showJoinLeaveMessages: true
        },
        createdAt: groupData.createdAt || new Date().toISOString()
    };
    
    appState.groups.set(group.id, group);
    notifyStateChange({ groups: { action: 'add', data: group } });
    
    return group;
}

// Gestión de amigos
export function addFriend(friendData) {
    const friend = {
        id: friendData.id || `friend_${Date.now()}`,
        username: friendData.username,
        displayName: friendData.displayName || friendData.username,
        avatar: friendData.avatar || '',
        status: friendData.status || 'offline',
        lastSeen: friendData.lastSeen || null,
        bio: friendData.bio || '',
        isOnline: friendData.status === 'online',
        mutualFriends: friendData.mutualFriends || 0,
        addedAt: new Date().toISOString()
    };
    
    appState.friends.set(friend.id, friend);
    appState.users.set(friend.id, friend);
    
    notifyStateChange({ friends: { action: 'add', data: friend } });
    
    return friend;
}

export function updateFriendStatus(friendId, status) {
    const friend = appState.friends.get(friendId);
    if (!friend) return;
    
    friend.status = status;
    friend.isOnline = status === 'online';
    if (status === 'offline') {
        friend.lastSeen = new Date().toISOString();
    }
    
    // También actualizar en cache de usuarios
    const user = appState.users.get(friendId);
    if (user) {
        user.status = status;
        user.isOnline = status === 'online';
        user.lastSeen = friend.lastSeen;
    }
    
    notifyStateChange({ friends: { action: 'statusUpdate', friendId, status } });
}

// Gestión de UI
export function setCurrentView(view) {
    const oldView = appState.ui.currentView;
    updateState({
        'ui.currentView': view
    });
    
    console.log(`Vista cambiada: ${oldView} → ${view}`);
}

export function setActiveChat(chatId) {
    const oldChatId = appState.ui.activeChat;
    
    updateState({
        'ui.activeChat': chatId,
        'ui.activeGroup': null // Limpiar grupo activo
    });
    
    // Marcar chat como leído si se selecciona
    if (chatId) {
        markChatAsRead(chatId);
    }
    
    console.log(`Chat activo: ${oldChatId} → ${chatId}`);
}

export function setActiveGroup(groupId) {
    const oldGroupId = appState.ui.activeGroup;
    
    updateState({
        'ui.activeGroup': groupId,
        'ui.activeChat': null // Limpiar chat activo
    });
    
    console.log(`Grupo activo: ${oldGroupId} → ${groupId}`);
}

export function toggleSidebar() {
    const collapsed = !appState.ui.sidebarCollapsed;
    updateState({
        'ui.sidebarCollapsed': collapsed
    });
}

export function setReplyingTo(messageId) {
    updateState({
        'ui.replyingTo': messageId
    });
}

// Gestión de notificaciones
export function addNotification(notificationData) {
    const notification = {
        id: notificationData.id || `notif_${Date.now()}`,
        type: notificationData.type || 'info',
        title: notificationData.title || '',
        message: notificationData.message || '',
        icon: notificationData.icon || null,
        duration: notificationData.duration || 4000,
        chatId: notificationData.chatId || null,
        senderId: notificationData.senderId || null,
        createdAt: new Date().toISOString(),
        isRead: false
    };
    
    appState.notifications.set(notification.id, notification);
    notifyStateChange({ notifications: { action: 'add', data: notification } });
    
    return notification;
}

export function removeNotification(notificationId) {
    const notification = appState.notifications.get(notificationId);
    if (!notification) return;
    
    appState.notifications.delete(notificationId);
    notifyStateChange({ notifications: { action: 'remove', id: notificationId } });
}

// Gestión de bots
export function updateBotsState(updates) {
    const oldState = { ...appState.bots };
    
    Object.assign(appState.bots, updates);
    
    notifyStateChange({ bots: { oldValue: oldState, newValue: appState.bots } });
}

// Gestión de configuración
export function updateSettings(path, value) {
    updateState({
        [`settings.${path}`]: value
    });
}

// =========================
// UTILIDADES DE ESTADO
// =========================

// Obtener chat por ID
export function getChatById(chatId) {
    return appState.chats.get(chatId);
}

// Obtener grupo por ID  
export function getGroupById(groupId) {
    return appState.groups.get(groupId);
}

// Obtener amigo por ID
export function getFriendById(friendId) {
    return appState.friends.get(friendId);
}

// Obtener todos los chats como array ordenado por última actividad
export function getAllChats() {
    return Array.from(appState.chats.values())
        .sort((a, b) => new Date(b.lastActivity) - new Date(a.lastActivity));
}

// Obtener todos los grupos como array ordenado por última actividad
export function getAllGroups() {
    return Array.from(appState.groups.values())
        .sort((a, b) => new Date(b.lastActivity) - new Date(a.lastActivity));
}

// Obtener amigos en línea
export function getOnlineFriends() {
    return Array.from(appState.friends.values())
        .filter(friend => friend.isOnline)
        .sort((a, b) => a.displayName.localeCompare(b.displayName));
}

// Contar mensajes no leídos totales
export function getTotalUnreadCount() {
    let total = 0;
    for (const chat of appState.chats.values()) {
        total += chat.unreadCount;
    }
    for (const group of appState.groups.values()) {
        total += group.unreadCount;
    }
    return total;
}

// Verificar si un chat está muteado
export function isChatMuted(chatId) {
    const mute = appState.mutes.get(chatId);
    if (!mute) return false;
    
    if (mute.type === 'permanent') return true;
    
    if (mute.type === 'temporary') {
        const now = new Date();
        const expiresAt = new Date(mute.expiresAt);
        return now < expiresAt;
    }
    
    return false;
}

// Debug: Imprimir estado completo
export function debugState() {
    console.log('=== ESTADO COMPLETO DE LA APLICACIÓN ===');
    console.log('Usuario:', appState.user);
    console.log('Configuración:', appState.settings);
    console.log('Chats:', Array.from(appState.chats.entries()));
    console.log('Grupos:', Array.from(appState.groups.entries()));
    console.log('Amigos:', Array.from(appState.friends.entries()));
    console.log('UI:', appState.ui);
    console.log('Bots:', appState.bots);
    console.log('Total no leídos:', getTotalUnreadCount());
    console.log('========================================');
}

// Inicializar estado por defecto (llamado en main.js)
export function initializeState() {
    // Detectar si es móvil
    const isMobile = window.innerWidth <= 768;
    updateState({
        'ui.isMobile': isMobile,
        'ui.sidebarCollapsed': isMobile
    });
    
    // Escuchar cambios de tamaño de pantalla
    window.addEventListener('resize', () => {
        const mobile = window.innerWidth <= 768;
        if (mobile !== appState.ui.isMobile) {
            updateState({
                'ui.isMobile': mobile,
                'ui.sidebarCollapsed': mobile || appState.ui.sidebarCollapsed
            });
        }
    });
    
    console.log('Estado inicializado');
}

// Exportar estado para debugging (no usar en producción)
if (typeof window !== 'undefined') {
    window.__APP_STATE__ = appState;
    window.__DEBUG_STATE__ = debugState;
}