/**
 * hooks.js - Sistema de hooks para integración futura con Socket.IO
 * 
 * Define stubs (funciones vacías) para todos los eventos que necesitará
 * la aplicación cuando se integre con un backend real usando Socket.IO.
 * Permite dejar el código "broadcast-ready" sin implementar la red.
 */

// Estado de conexión simulado
let connectionState = {
    connected: false,
    socket: null,
    userId: null,
    reconnectAttempts: 0,
    lastPing: null,
    latency: 0
};

// Lista de eventos registrados para debugging
const registeredEvents = new Set();
const emittedEvents = new Map(); // Contador de eventos emitidos

// =========================
// CONFIGURACIÓN DE HOOKS
// =========================

const HOOKS_CONFIG = {
    enableLogging: true,
    logEmits: true,
    logReceives: true,
    simulateLatency: false,
    latencyMs: 100,
    enableMockResponses: true
};

// =========================
// UTILIDADES DE LOGGING
// =========================

/**
 * Registra un evento emitido para debugging
 */
function logEmit(eventName, data) {
    if (!HOOKS_CONFIG.logEmits) return;
    
    // Contar eventos
    const count = emittedEvents.get(eventName) || 0;
    emittedEvents.set(eventName, count + 1);
    
    console.log(`🔄 [EMIT] ${eventName}`, {
        data: data,
        count: count + 1,
        timestamp: new Date().toISOString()
    });
}

/**
 * Registra un evento recibido para debugging
 */
function logReceive(eventName, data) {
    if (!HOOKS_CONFIG.logReceives) return;
    
    console.log(`📥 [RECEIVE] ${eventName}`, {
        data: data,
        timestamp: new Date().toISOString()
    });
}

/**
 * Simula latencia de red si está habilitada
 */
async function simulateNetworkLatency() {
    if (HOOKS_CONFIG.simulateLatency && HOOKS_CONFIG.latencyMs > 0) {
        return new Promise(resolve => setTimeout(resolve, HOOKS_CONFIG.latencyMs));
    }
}

// =========================
// GESTIÓN DE CONEXIÓN
// =========================

/**
 * Inicializa la conexión simulada
 */
export function initializeConnection(userId) {
    console.log('🔌 Inicializando hooks de conexión para usuario:', userId);
    
    connectionState.connected = true;
    connectionState.userId = userId;
    connectionState.reconnectAttempts = 0;
    connectionState.lastPing = Date.now();
    
    // Simular evento de conexión establecida
    setTimeout(() => {
        logReceive('connected', { userId, timestamp: Date.now() });
    }, 100);
    
    return connectionState;
}

/**
 * Cierra la conexión simulada
 */
export function disconnectConnection() {
    console.log('🔌 Desconectando hooks...');
    
    connectionState.connected = false;
    connectionState.socket = null;
    connectionState.userId = null;
    
    logReceive('disconnected', { timestamp: Date.now() });
    
    return connectionState;
}

/**
 * Obtiene el estado actual de conexión
 */
export function getConnectionState() {
    return { ...connectionState };
}

// =========================
// HOOKS DE AUTENTICACIÓN
// =========================

/**
 * Emite evento de login
 */
export function emitLogin(credentials) {
    logEmit('auth:login', credentials);
    
    // TODO: Integración real con backend
    // socket.emit('auth:login', credentials);
    
    // Mock response simulado
    if (HOOKS_CONFIG.enableMockResponses) {
        setTimeout(() => {
            logReceive('auth:login:success', {
                user: {
                    id: `user_${Date.now()}`,
                    username: credentials.username,
                    token: `mock_token_${Math.random()}`
                }
            });
        }, 200);
    }
}

/**
 * Emite evento de logout
 */
export function emitLogout() {
    logEmit('auth:logout', { userId: connectionState.userId });
    
    // TODO: socket.emit('auth:logout');
    
    if (HOOKS_CONFIG.enableMockResponses) {
        setTimeout(() => {
            logReceive('auth:logout:success', { timestamp: Date.now() });
        }, 100);
    }
}

/**
 * Emite cambio de estado del usuario
 */
export function emitUserStatusChange(status) {
    logEmit('user:status:change', { 
        userId: connectionState.userId, 
        status,
        timestamp: Date.now() 
    });
    
    // TODO: socket.emit('user:status:change', { status });
}

// =========================
// HOOKS DE MENSAJERÍA
// =========================

/**
 * Emite un mensaje de chat
 */
export function emitMessage(messageData) {
    const emitData = {
        ...messageData,
        senderId: connectionState.userId,
        timestamp: Date.now(),
        id: `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    };
    
    logEmit('chat:message:send', emitData);
    
    // TODO: socket.emit('chat:message:send', emitData);
    
    // Simular confirmación de envío
    if (HOOKS_CONFIG.enableMockResponses) {
        setTimeout(() => {
            logReceive('chat:message:sent', {
                messageId: emitData.id,
                status: 'sent',
                timestamp: Date.now()
            });
        }, 50);
    }
}

/**
 * Emite indicador de escritura
 */
export function emitTyping(chatId, isTyping = true) {
    logEmit('chat:typing', {
        chatId,
        userId: connectionState.userId,
        isTyping,
        timestamp: Date.now()
    });
    
    // TODO: socket.emit('chat:typing', { chatId, isTyping });
}

/**
 * Emite que se ha leído un mensaje
 */
export function emitMessageRead(messageId, chatId) {
    logEmit('chat:message:read', {
        messageId,
        chatId,
        userId: connectionState.userId,
        timestamp: Date.now()
    });
    
    // TODO: socket.emit('chat:message:read', { messageId, chatId });
}

/**
 * Emite respuesta a un mensaje
 */
export function emitMessageReply(replyData) {
    const emitData = {
        ...replyData,
        senderId: connectionState.userId,
        timestamp: Date.now(),
        id: `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    };
    
    logEmit('chat:message:reply', emitData);
    
    // TODO: socket.emit('chat:message:reply', emitData);
}

/**
 * Emite eliminación de mensaje
 */
export function emitMessageDelete(messageId, chatId) {
    logEmit('chat:message:delete', {
        messageId,
        chatId,
        userId: connectionState.userId,
        timestamp: Date.now()
    });
    
    // TODO: socket.emit('chat:message:delete', { messageId, chatId });
}

// =========================
// HOOKS DE GRUPOS
// =========================

/**
 * Emite creación de grupo
 */
export function emitGroupCreate(groupData) {
    const emitData = {
        ...groupData,
        createdBy: connectionState.userId,
        timestamp: Date.now(),
        id: `group_${Date.now()}`
    };
    
    logEmit('group:create', emitData);
    
    // TODO: socket.emit('group:create', emitData);
}

/**
 * Emite unirse a grupo
 */
export function emitGroupJoin(groupId) {
    logEmit('group:join', {
        groupId,
        userId: connectionState.userId,
        timestamp: Date.now()
    });
    
    // TODO: socket.emit('group:join', { groupId });
}

/**
 * Emite salir de grupo
 */
export function emitGroupLeave(groupId) {
    logEmit('group:leave', {
        groupId,
        userId: connectionState.userId,
        timestamp: Date.now()
    });
    
    // TODO: socket.emit('group:leave', { groupId });
}

/**
 * Emite mensaje de grupo
 */
export function emitGroupMessage(messageData) {
    const emitData = {
        ...messageData,
        senderId: connectionState.userId,
        timestamp: Date.now(),
        id: `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    };
    
    logEmit('group:message:send', emitData);
    
    // TODO: socket.emit('group:message:send', emitData);
}

// =========================
// HOOKS DE AMIGOS
// =========================

/**
 * Emite solicitud de amistad
 */
export function emitFriendRequest(targetUserId) {
    logEmit('friend:request:send', {
        fromUserId: connectionState.userId,
        toUserId: targetUserId,
        timestamp: Date.now()
    });
    
    // TODO: socket.emit('friend:request:send', { targetUserId });
}

/**
 * Emite respuesta a solicitud de amistad
 */
export function emitFriendResponse(requestId, accepted) {
    logEmit('friend:request:respond', {
        requestId,
        accepted,
        userId: connectionState.userId,
        timestamp: Date.now()
    });
    
    // TODO: socket.emit('friend:request:respond', { requestId, accepted });
}

/**
 * Emite eliminar amigo
 */
export function emitFriendRemove(friendId) {
    logEmit('friend:remove', {
        userId: connectionState.userId,
        friendId,
        timestamp: Date.now()
    });
    
    // TODO: socket.emit('friend:remove', { friendId });
}

// =========================
// HOOKS DE ACTIVIDAD UI
// =========================

/**
 * Emite que el usuario hizo clic
 */
export function emitClick(elementType, elementId, metadata = {}) {
    logEmit('ui:click', {
        userId: connectionState.userId,
        elementType,
        elementId,
        metadata,
        timestamp: Date.now()
    });
    
    // TODO: socket.emit('ui:click', { elementType, elementId, metadata });
}

/**
 * Emite movimiento del mouse (throttled)
 */
let lastMouseEmit = 0;
export function emitMouseMove(x, y, throttleMs = 100) {
    const now = Date.now();
    if (now - lastMouseEmit < throttleMs) return;
    
    lastMouseEmit = now;
    logEmit('ui:mouse:move', {
        userId: connectionState.userId,
        x,
        y,
        timestamp: now
    });
    
    // TODO: socket.emit('ui:mouse:move', { x, y });
}

/**
 * Emite cambio de vista
 */
export function emitViewChange(fromView, toView) {
    logEmit('ui:view:change', {
        userId: connectionState.userId,
        fromView,
        toView,
        timestamp: Date.now()
    });
    
    // TODO: socket.emit('ui:view:change', { fromView, toView });
}

/**
 * Emite evento de foco en input
 */
export function emitInputFocus(inputId, inputType) {
    logEmit('ui:input:focus', {
        userId: connectionState.userId,
        inputId,
        inputType,
        timestamp: Date.now()
    });
    
    // TODO: socket.emit('ui:input:focus', { inputId, inputType });
}

/**
 * Emite evento de desenfoque de input
 */
export function emitInputBlur(inputId, inputType, duration) {
    logEmit('ui:input:blur', {
        userId: connectionState.userId,
        inputId,
        inputType,
        duration,
        timestamp: Date.now()
    });
    
    // TODO: socket.emit('ui:input:blur', { inputId, inputType, duration });
}

// =========================
// HOOKS DE NOTIFICACIONES
// =========================

/**
 * Emite que se mostró una notificación
 */
export function emitNotificationShown(notificationData) {
    logEmit('notification:shown', {
        userId: connectionState.userId,
        ...notificationData,
        timestamp: Date.now()
    });
    
    // TODO: socket.emit('notification:shown', notificationData);
}

/**
 * Emite que se hizo clic en una notificación
 */
export function emitNotificationClicked(notificationId, action) {
    logEmit('notification:clicked', {
        userId: connectionState.userId,
        notificationId,
        action,
        timestamp: Date.now()
    });
    
    // TODO: socket.emit('notification:clicked', { notificationId, action });
}

// =========================
// HOOKS DE SISTEMA
// =========================

/**
 * Emite ping para mantener conexión viva
 */
export function emitPing() {
    const timestamp = Date.now();
    connectionState.lastPing = timestamp;
    
    logEmit('system:ping', {
        userId: connectionState.userId,
        timestamp
    });
    
    // TODO: socket.emit('ping', { timestamp });
    
    // Simular pong response
    if (HOOKS_CONFIG.enableMockResponses) {
        setTimeout(() => {
            const pongTime = Date.now();
            connectionState.latency = pongTime - timestamp;
            logReceive('system:pong', {
                timestamp: pongTime,
                latency: connectionState.latency
            });
        }, 10);
    }
}

/**
 * Emite métricas de rendimiento
 */
export function emitPerformanceMetrics(metrics) {
    logEmit('system:performance', {
        userId: connectionState.userId,
        ...metrics,
        timestamp: Date.now()
    });
    
    // TODO: socket.emit('system:performance', metrics);
}

/**
 * Emite evento de error
 */
export function emitError(errorData) {
    logEmit('system:error', {
        userId: connectionState.userId,
        ...errorData,
        timestamp: Date.now()
    });
    
    // TODO: socket.emit('system:error', errorData);
}

// =========================
// REGISTRO DE LISTENERS
// =========================

/**
 * Registra un listener para eventos entrantes (stub)
 */
export function onReceive(eventName, callback) {
    registeredEvents.add(eventName);
    
    console.log(`📝 Registrado listener para evento: ${eventName}`);
    
    // TODO: En integración real:
    // socket.on(eventName, callback);
    
    // Retornar función para desregistrar
    return () => {
        registeredEvents.delete(eventName);
        console.log(`🗑️ Desregistrado listener para evento: ${eventName}`);
        // TODO: socket.off(eventName, callback);
    };
}

/**
 * Remueve todos los listeners registrados
 */
export function removeAllListeners() {
    console.log('🗑️ Removiendo todos los listeners...');
    registeredEvents.clear();
    
    // TODO: socket.removeAllListeners();
}

// =========================
// UTILIDADES DE DEBUGGING
// =========================

/**
 * Obtiene estadísticas de eventos
 */
export function getEventStats() {
    return {
        registeredEvents: Array.from(registeredEvents),
        emittedEvents: Object.fromEntries(emittedEvents),
        connectionState: { ...connectionState },
        config: { ...HOOKS_CONFIG }
    };
}

/**
 * Limpia estadísticas de eventos
 */
export function clearEventStats() {
    emittedEvents.clear();
    console.log('📊 Estadísticas de eventos limpiadas');
}

/**
 * Activa/desactiva logging
 */
export function toggleLogging(enabled) {
    HOOKS_CONFIG.enableLogging = enabled;
    HOOKS_CONFIG.logEmits = enabled;
    HOOKS_CONFIG.logReceives = enabled;
    
    console.log(`📝 Logging de hooks ${enabled ? 'activado' : 'desactivado'}`);
}

/**
 * Simula un evento entrante para testing
 */
export function simulateIncomingEvent(eventName, data) {
    logReceive(eventName, data);
    
    // En una implementación real, esto dispararía los callbacks registrados
    console.log(`🧪 Evento simulado: ${eventName}`, data);
}

// =========================
// INICIALIZACIÓN Y CONFIGURACIÓN
// =========================

/**
 * Configura los hooks con opciones personalizadas
 */
export function configureHooks(options = {}) {
    Object.assign(HOOKS_CONFIG, options);
    console.log('⚙️ Hooks configurados:', HOOKS_CONFIG);
}

/**
 * Inicializa el sistema de hooks
 */
export function initializeHooks() {
    console.log('🔧 Inicializando sistema de hooks...');
    
    // Configurar ping automático cada 30 segundos
    setInterval(() => {
        if (connectionState.connected) {
            emitPing();
        }
    }, 30000);
    
    console.log('✅ Sistema de hooks inicializado correctamente');
    console.log('📋 Para integración futura, reemplazar stubs con Socket.IO real');
    
    return true;
}

// Exportar configuración para debugging
export { HOOKS_CONFIG, connectionState };

// Debug global
if (typeof window !== 'undefined') {
    window.__HOOKS_DEBUG__ = {
        getStats: getEventStats,
        clearStats: clearEventStats,
        toggleLogging,
        simulateEvent: simulateIncomingEvent,
        connectionState: () => connectionState
    };
}

console.log('Módulo hooks.js cargado correctamente - Stubs listos para Socket.IO');