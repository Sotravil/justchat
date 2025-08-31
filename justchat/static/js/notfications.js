/**
 * notifications.js - Sistema de notificaciones tipo "toast"
 * 
 * Gestiona las notificaciones flash que aparecen en la parte superior central
 * de la pantalla con barra de progreso que se drena según el tiempo restante.
 * Respeta configuración de mutes y tiene animaciones suaves.
 */

import { isChatMuted, getStateSlice } from './state.js';
import { emitNotificationShown, emitNotificationClicked } from './hooks.js';
import { announceToScreenReader } from './accessibility.js';

// Contenedor de notificaciones activas
const activeNotifications = new Map();

// Configuración del sistema de notificaciones
const NOTIFICATION_CONFIG = {
    maxVisible: 5, // Máximo de notificaciones visibles simultaneamente
    defaultDuration: 4000, // Duración por defecto en ms
    animationDuration: 400, // Duración de animaciones
    stackSpacing: 8, // Espaciado entre notificaciones
    pauseOnHover: true, // Pausar progreso al hacer hover
    enableSounds: false, // No implementado - sin permisos de browser
    position: 'top-center', // Posición de las notificaciones
    enableProgressBar: true
};

// Tipos de notificación con configuración específica
const NOTIFICATION_TYPES = {
    info: {
        icon: 'ℹ',
        className: 'info',
        duration: 4000,
        priority: 1
    },
    success: {
        icon: '✓',
        className: 'success',
        duration: 3000,
        priority: 2
    },
    warning: {
        icon: '⚠',
        className: 'warning',
        duration: 5000,
        priority: 3
    },
    error: {
        icon: '✕',
        className: 'error',
        duration: 6000,
        priority: 4
    },
    message: {
        icon: '💬',
        className: 'info',
        duration: 4000,
        priority: 1
    },
    mention: {
        icon: '@',
        className: 'mention',
        duration: 6000,
        priority: 5
    },
    whisper: {
        icon: '🔒',
        className: 'whisper',
        duration: 5000,
        priority: 4
    },
    group: {
        icon: '👥',
        className: 'info',
        duration: 4000,
        priority: 2
    }
};

// =========================
// UTILIDADES DE NOTIFICACIONES
// =========================

/**
 * Obtiene o crea el contenedor de notificaciones
 */
function getNotificationsContainer() {
    let container = document.getElementById('notifications-container');
    
    if (!container) {
        container = document.createElement('div');
        container.id = 'notifications-container';
        container.className = 'notifications-container';
        container.setAttribute('aria-live', 'polite');
        container.setAttribute('aria-label', 'Notificaciones');
        document.body.appendChild(container);
    }
    
    return container;
}

/**
 * Verifica si una notificación debe ser mostrada según configuración de mutes
 */
function shouldShowNotification(notificationData) {
    const { type, chatId, senderId } = notificationData;
    
    // Verificar si las notificaciones están habilitadas globalmente
    const notificationsEnabled = getStateSlice('settings.notifications.enabled');
    if (!notificationsEnabled) return false;
    
    // Si hay un chat asociado, verificar mute
    if (chatId && isChatMuted(chatId)) {
        // Verificar override para menciones
        const mentionOverride = getStateSlice('settings.notifications.mentionOverride');
        
        if (type === 'mention' && mentionOverride) {
            // Las menciones pueden override mutes temporales, pero no permanentes
            const mute = getStateSlice(`mutes.${chatId}`);
            if (mute && mute.type === 'permanent') {
                return false; // Mute permanente siempre gana
            }
            return true; // Mostrar mención a pesar del mute temporal
        }
        
        return false; // Chat muteado
    }
    
    // No mostrar notificaciones de mensajes propios
    const currentUserId = getStateSlice('user.id');
    if (senderId === currentUserId) return false;
    
    // No mostrar si el chat está actualmente abierto
    const activeChat = getStateSlice('ui.activeChat');
    const activeGroup = getStateSlice('ui.activeGroup');
    
    if (chatId === activeChat || chatId === activeGroup) {
        return false;
    }
    
    return true;
}

/**
 * Crea el elemento DOM de una notificación
 */
function createNotificationElement(notification) {
    const { id, type, title, message, icon, duration, actions = [] } = notification;
    const typeConfig = NOTIFICATION_TYPES[type] || NOTIFICATION_TYPES.info;
    
    // Contenedor principal
    const element = document.createElement('div');
    element.id = `notification-${id}`;
    element.className = `notification ${typeConfig.className}`;
    element.setAttribute('role', 'alert');
    element.setAttribute('aria-live', type === 'error' ? 'assertive' : 'polite');
    element.setAttribute('data-type', type);
    element.setAttribute('data-id', id);
    
    // Contenido de la notificación
    const content = document.createElement('div');
    content.className = 'notification-content';
    
    // Icono
    const iconElement = document.createElement('div');
    iconElement.className = `notification-icon icon-${type}`;
    iconElement.textContent = icon || typeConfig.icon;
    iconElement.setAttribute('aria-hidden', 'true');
    content.appendChild(iconElement);
    
    // Cuerpo del mensaje
    const body = document.createElement('div');
    body.className = 'notification-body';
    
    if (title) {
        const titleElement = document.createElement('div');
        titleElement.className = 'notification-title';
        titleElement.textContent = title;
        body.appendChild(titleElement);
    }
    
    if (message) {
        const messageElement = document.createElement('div');
        messageElement.className = 'notification-message';
        messageElement.textContent = message;
        body.appendChild(messageElement);
    }
    
    content.appendChild(body);
    
    // Acciones
    const actionsContainer = document.createElement('div');
    actionsContainer.className = 'notification-actions';
    
    // Botón de cerrar
    const closeBtn = document.createElement('button');
    closeBtn.className = 'notification-close';
    closeBtn.innerHTML = '✕';
    closeBtn.setAttribute('aria-label', 'Cerrar notificación');
    closeBtn.addEventListener('click', () => {
        removeNotification(id);
    });
    actionsContainer.appendChild(closeBtn);
    
    content.appendChild(actionsContainer);
    element.appendChild(content);
    
    // Barra de progreso si está habilitada
    if (NOTIFICATION_CONFIG.enableProgressBar && duration > 0) {
        const progressContainer = document.createElement('div');
        progressContainer.className = 'notification-progress';
        
        const progressBar = document.createElement('div');
        progressBar.className = 'notification-progress-bar';
        progressContainer.appendChild(progressBar);
        
        element.appendChild(progressContainer);
        
        // Configurar animación de la barra de progreso
        setTimeout(() => {
            progressBar.style.animationDuration = `${duration}ms`;
            progressBar.classList.add('draining');
        }, 50);
    }
    
    return element;
}

/**
 * Posiciona las notificaciones en el stack
 */
function repositionNotifications() {
    const container = getNotificationsContainer();
    const notifications = Array.from(container.children);
    
    // Limitar cantidad visible
    if (notifications.length > NOTIFICATION_CONFIG.maxVisible) {
        const excess = notifications.slice(NOTIFICATION_CONFIG.maxVisible);
        excess.forEach(notification => {
            notification.style.display = 'none';
        });
    }
    
    // Aplicar transformaciones de stack para crear efecto de profundidad
    notifications.slice(0, NOTIFICATION_CONFIG.maxVisible).forEach((notification, index) => {
        const scale = 1 - (index * 0.02);
        const translateY = index * 2;
        const opacity = 1 - (index * 0.1);
        
        notification.style.transform = `translateY(${translateY}px) scale(${scale})`;
        notification.style.opacity = opacity.toString();
        notification.style.zIndex = (1000 - index).toString();
    });
}

// =========================
// API PRINCIPAL DE NOTIFICACIONES
// =========================

/**
 * Muestra una nueva notificación
 */
export function notify(options) {
    const {
        type = 'info',
        title = '',
        message = '',
        icon = null,
        duration = null,
        chatId = null,
        senderId = null,
        data = {},
        actions = []
    } = options;
    
    // Crear objeto de notificación
    const notification = {
        id: `notif_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        type,
        title,
        message,
        icon,
        duration: duration || NOTIFICATION_TYPES[type]?.duration || NOTIFICATION_CONFIG.defaultDuration,
        chatId,
        senderId,
        data,
        actions,
        createdAt: Date.now(),
        isPaused: false
    };
    
    // Verificar si debe mostrarse
    if (!shouldShowNotification(notification)) {
        console.log('Notificación bloqueada por configuración de mutes:', notification);
        return null;
    }
    
    // Crear elemento DOM
    const element = createNotificationElement(notification);
    
    // Configurar eventos
    setupNotificationEvents(element, notification);
    
    // Añadir al contenedor
    const container = getNotificationsContainer();
    container.insertBefore(element, container.firstChild);
    
    // Añadir al registro
    activeNotifications.set(notification.id, {
        ...notification,
        element,
        timer: null
    });
    
    // Reposicionar notificaciones
    repositionNotifications();
    
    // Configurar auto-remove si tiene duración
    if (notification.duration > 0) {
        scheduleRemoval(notification.id, notification.duration);
    }
    
    // Emitir evento de hook
    emitNotificationShown(notification);
    
    // Anunciar al lector de pantalla
    const announcement = title ? `${title}. ${message}` : message;
    announceToScreenReader(announcement, type === 'error' ? 'assertive' : 'polite');
    
    console.log(`🔔 Notificación mostrada:`, notification);
    
    return notification.id;
}

/**
 * Configura los eventos de una notificación
 */
function setupNotificationEvents(element, notification) {
    // Pausar/reanudar en hover
    if (NOTIFICATION_CONFIG.pauseOnHover) {
        element.addEventListener('mouseenter', () => {
            pauseNotification(notification.id);
        });
        
        element.addEventListener('mouseleave', () => {
            resumeNotification(notification.id);
        });
    }
    
    // Click en la notificación
    element.addEventListener('click', (e) => {
        if (e.target.classList.contains('notification-close')) {
            return; // El botón de cerrar tiene su propio handler
        }
        
        // Emitir evento de click
        emitNotificationClicked(notification.id, 'click');
        
        // Si tiene chatId, abrir ese chat
        if (notification.chatId) {
            openChat(notification.chatId);
        }
        
        // Cerrar notificación
        removeNotification(notification.id);
    });
    
    // Navegación por teclado
    element.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            element.click();
        } else if (e.key === 'Escape') {
            e.preventDefault();
            removeNotification(notification.id);
        }
    });
}

/**
 * Programa la eliminación automática de una notificación
 */
function scheduleRemoval(notificationId, duration) {
    const timer = setTimeout(() => {
        removeNotification(notificationId);
    }, duration);
    
    const notifData = activeNotifications.get(notificationId);
    if (notifData) {
        notifData.timer = timer;
    }
}

/**
 * Pausa una notificación (detiene el timer)
 */
function pauseNotification(notificationId) {
    const notifData = activeNotifications.get(notificationId);
    if (!notifData || notifData.isPaused) return;
    
    if (notifData.timer) {
        clearTimeout(notifData.timer);
        notifData.timer = null;
    }
    
    notifData.isPaused = true;
    
    // Pausar animación de la barra de progreso
    const progressBar = notifData.element.querySelector('.notification-progress-bar');
    if (progressBar) {
        progressBar.style.animationPlayState = 'paused';
    }
}

/**
 * Reanuda una notificación pausada
 */
function resumeNotification(notificationId) {
    const notifData = activeNotifications.get(notificationId);
    if (!notifData || !notifData.isPaused) return;
    
    notifData.isPaused = false;
    
    // Reanudar animación
    const progressBar = notifData.element.querySelector('.notification-progress-bar');
    if (progressBar) {
        progressBar.style.animationPlayState = 'running';
    }
    
    // Programar eliminación con tiempo restante (simplificado)
    const elapsedTime = Date.now() - notifData.createdAt;
    const remainingTime = Math.max(0, notifData.duration - elapsedTime);
    
    if (remainingTime > 0) {
        scheduleRemoval(notificationId, remainingTime);
    }
}

/**
 * Elimina una notificación
 */
export function removeNotification(notificationId) {
    const notifData = activeNotifications.get(notificationId);
    if (!notifData) return false;
    
    const { element, timer } = notifData;
    
    // Cancelar timer si existe
    if (timer) {
        clearTimeout(timer);
    }
    
    // Añadir clase de eliminación
    element.classList.add('removing');
    
    // Esperar animación y remover del DOM
    setTimeout(() => {
        if (element.parentNode) {
            element.parentNode.removeChild(element);
        }
        
        activeNotifications.delete(notificationId);
        repositionNotifications();
    }, NOTIFICATION_CONFIG.animationDuration);
    
    return true;
}

/**
 * Elimina todas las notificaciones
 */
export function clearAllNotifications() {
    const container = getNotificationsContainer();
    
    // Remover todas las notificaciones activas
    for (const [notificationId] of activeNotifications) {
        removeNotification(notificationId);
    }
    
    console.log('🔔 Todas las notificaciones eliminadas');
}

// =========================
// FUNCIONES DE CONVENIENCIA
// =========================

/**
 * Muestra notificación de información
 */
export function notifyInfo(title, message, options = {}) {
    return notify({
        type: 'info',
        title,
        message,
        ...options
    });
}

/**
 * Muestra notificación de éxito
 */
export function notifySuccess(title, message, options = {}) {
    return notify({
        type: 'success',
        title,
        message,
        ...options
    });
}

/**
 * Muestra notificación de advertencia
 */
export function notifyWarning(title, message, options = {}) {
    return notify({
        type: 'warning',
        title,
        message,
        ...options
    });
}

/**
 * Muestra notificación de error
 */
export function notifyError(title, message, options = {}) {
    return notify({
        type: 'error',
        title,
        message,
        ...options
    });
}

/**
 * Muestra notificación de mensaje recibido
 */
export function notifyMessage(senderName, messageText, chatId, senderId) {
    return notify({
        type: 'message',
        title: senderName,
        message: messageText,
        chatId,
        senderId,
        duration: 4000
    });
}

/**
 * Muestra notificación de mención
 */
export function notifyMention(senderName, messageText, chatId, senderId) {
    return notify({
        type: 'mention',
        title: `${senderName} te mencionó`,
        message: messageText,
        chatId,
        senderId,
        duration: 6000
    });
}

/**
 * Muestra notificación de whisper
 */
export function notifyWhisper(senderName, messageText, chatId, senderId) {
    return notify({
        type: 'whisper',
        title: `Whisper de ${senderName}`,
        message: messageText,
        chatId,
        senderId,
        duration: 5000
    });
}

/**
 * Muestra notificación de grupo
 */
export function notifyGroup(groupName, senderName, messageText, groupId, senderId) {
    return notify({
        type: 'group',
        title: `${groupName} - ${senderName}`,
        message: messageText,
        chatId: groupId,
        senderId,
        duration: 4000
    });
}

// =========================
// UTILIDADES DE INTEGRACIÓN
// =========================

/**
 * Abre un chat (integración con UI)
 */
function openChat(chatId) {
    // Esta función será implementada cuando tengamos el módulo UI
    console.log(`🔗 Abriendo chat: ${chatId}`);
    
    // Emitir evento personalizado para que UI.js lo maneje
    document.dispatchEvent(new CustomEvent('openChat', {
        detail: { chatId }
    }));
}

/**
 * Obtiene estadísticas de notificaciones
 */
export function getNotificationStats() {
    return {
        active: activeNotifications.size,
        config: { ...NOTIFICATION_CONFIG },
        types: { ...NOTIFICATION_TYPES },
        activeIds: Array.from(activeNotifications.keys())
    };
}

/**
 * Configura el sistema de notificaciones
 */
export function configureNotifications(options) {
    Object.assign(NOTIFICATION_CONFIG, options);
    
    console.log('🔧 Configuración de notificaciones actualizada:', NOTIFICATION_CONFIG);
}

// =========================
// INTEGRACIÓN CON EVENTOS DEL SISTEMA
// =========================

/**
 * Maneja nuevos mensajes del sistema de estado
 */
export function handleNewMessage(messageData) {
    const { chatId, senderId, senderName, text, type, mentions = [] } = messageData;
    
    // Verificar si el usuario actual está mencionado
    const currentUserId = getStateSlice('user.id');
    const isMentioned = mentions.includes(currentUserId);
    
    if (isMentioned) {
        notifyMention(senderName, text, chatId, senderId);
    } else if (type === 'whisper') {
        notifyWhisper(senderName, text, chatId, senderId);
    } else {
        // Determinar si es grupo o chat privado
        const isGroup = getStateSlice(`groups.${chatId}`) !== undefined;
        
        if (isGroup) {
            const groupName = getStateSlice(`groups.${chatId}.name`) || 'Grupo';
            notifyGroup(groupName, senderName, text, chatId, senderId);
        } else {
            notifyMessage(senderName, text, chatId, senderId);
        }
    }
}

// =========================
// LIMPIEZA Y CLEANUP
// =========================

/**
 * Limpia todas las notificaciones y listeners
 */
export function cleanup() {
    clearAllNotifications();
    
    // Limpiar timers pendientes
    for (const [_, notifData] of activeNotifications) {
        if (notifData.timer) {
            clearTimeout(notifData.timer);
        }
    }
    
    activeNotifications.clear();
    
    console.log('🧹 Sistema de notificaciones limpiado');
}

// =========================
// INICIALIZACIÓN
// =========================

/**
 * Inicializa el sistema de notificaciones
 */
export function initNotifications() {
    console.log('🔔 Inicializando sistema de notificaciones...');
    
    // Crear contenedor si no existe
    getNotificationsContainer();
    
    // Configurar limpieza al salir de la página
    window.addEventListener('beforeunload', cleanup);
    
    console.log('✅ Sistema de notificaciones inicializado');
    console.log('Configuración:', NOTIFICATION_CONFIG);
    
    // Mostrar notificación de bienvenida (después de login)
    setTimeout(() => {
        const isLoggedIn = getStateSlice('user.isLoggedIn');
        if (isLoggedIn) {
            notifySuccess('¡Bienvenido!', 'Aplicación de chat lista para usar');
        }
    }, 1000);
}

// Debug global
if (typeof window !== 'undefined') {
    window.__NOTIFICATIONS_DEBUG__ = {
        notify,
        getStats: getNotificationStats,
        clear: clearAllNotifications,
        active: () => Array.from(activeNotifications.entries())
    };
}

console.log('Módulo notifications.js cargado correctamente');