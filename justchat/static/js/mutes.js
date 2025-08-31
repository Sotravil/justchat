/**
 * mutes.js - Sistema de silenciado de chats y grupos
 * 
 * Gestiona el silenciado temporal y permanente de chats y grupos.
 * Incluye opciones de override para menciones y gestión de expiración.
 */

import { updateState, getStateSlice } from './state.js';
import { saveMutes } from './storage.js';
import { notifySuccess, notifyInfo } from './notifications.js';
import { announceChange } from './accessibility.js';

// Configuración del sistema de mutes
const MUTE_CONFIG = {
    enableMentionOverride: true, // Override mutes para menciones por defecto
    autoCleanupExpired: true, // Limpiar mutes expirados automáticamente
    persistChanges: true, // Guardar cambios en localStorage
    notifyChanges: true // Mostrar notificaciones de cambios
};

// Duraciones predefinidas para mutes temporales (en milisegundos)
export const MUTE_DURATIONS = {
    '5min': 5 * 60 * 1000,
    '30min': 30 * 60 * 1000,
    '1hour': 60 * 60 * 1000,
    '4hours': 4 * 60 * 60 * 1000,
    '8hours': 8 * 60 * 60 * 1000,
    '1day': 24 * 60 * 60 * 1000,
    '3days': 3 * 24 * 60 * 60 * 1000,
    '1week': 7 * 24 * 60 * 60 * 1000,
    '1month': 30 * 24 * 60 * 60 * 1000
};

// Labels legibles para las duraciones
export const MUTE_DURATION_LABELS = {
    '5min': '5 minutos',
    '30min': '30 minutos',
    '1hour': '1 hora',
    '4hours': '4 horas',
    '8hours': '8 horas',
    '1day': '1 día',
    '3days': '3 días',
    '1week': '1 semana',
    '1month': '1 mes'
};

// Intervalos para limpieza automática
let cleanupInterval = null;

// =========================
// FUNCIONES PRINCIPALES DE MUTE
// =========================

/**
 * Silencia un chat o grupo temporalmente
 * @param {string} chatId - ID del chat o grupo
 * @param {string} duration - Duración (key de MUTE_DURATIONS)
 * @param {Object} options - Opciones adicionales
 */
export function muteChat(chatId, duration = '1hour', options = {}) {
    const {
        allowMentionOverride = MUTE_CONFIG.enableMentionOverride,
        reason = '',
        notify = MUTE_CONFIG.notifyChanges
    } = options;
    
    if (!chatId) {
        console.error('ID de chat requerido para mute');
        return false;
    }
    
    const durationMs = MUTE_DURATIONS[duration];
    if (!durationMs) {
        console.error('Duración de mute inválida:', duration);
        return false;
    }
    
    const now = new Date();
    const expiresAt = new Date(now.getTime() + durationMs);
    
    const muteData = {
        chatId,
        type: 'temporary',
        duration: durationMs,
        createdAt: now.toISOString(),
        expiresAt: expiresAt.toISOString(),
        allowMentionOverride,
        reason: reason.trim(),
        isActive: true
    };
    
    // Actualizar estado
    const currentMutes = getStateSlice('mutes') || new Map();
    currentMutes.set(chatId, muteData);
    
    updateState({
        [`mutes`]: currentMutes
    });
    
    // Persistir si está habilitado
    if (MUTE_CONFIG.persistChanges) {
        saveMutes(currentMutes);
    }
    
    // Obtener nombre del chat para notificación
    const chatName = getChatName(chatId);
    const durationLabel = MUTE_DURATION_LABELS[duration] || duration;
    
    // Notificar
    if (notify) {
        notifySuccess(
            'Chat silenciado', 
            `${chatName} silenciado por ${durationLabel}`,
            { duration: 3000 }
        );
    }
    
    // Anunciar para accesibilidad
    announceChange(`Chat ${chatName} silenciado por ${durationLabel}`);
    
    console.log(`🔇 Chat silenciado:`, {
        chatId,
        chatName,
        duration: durationLabel,
        expiresAt: expiresAt.toISOString()
    });
    
    return muteData;
}

/**
 * Silencia un chat o grupo permanentemente
 * @param {string} chatId - ID del chat o grupo
 * @param {Object} options - Opciones adicionales
 */
export function muteChatPermanent(chatId, options = {}) {
    const {
        reason = '',
        notify = MUTE_CONFIG.notifyChanges
    } = options;
    
    if (!chatId) {
        console.error('ID de chat requerido para mute permanente');
        return false;
    }
    
    const muteData = {
        chatId,
        type: 'permanent',
        createdAt: new Date().toISOString(),
        reason: reason.trim(),
        isActive: true,
        allowMentionOverride: false // Los mutes permanentes nunca permiten override
    };
    
    // Actualizar estado
    const currentMutes = getStateSlice('mutes') || new Map();
    currentMutes.set(chatId, muteData);
    
    updateState({
        [`mutes`]: currentMutes
    });
    
    // Persistir
    if (MUTE_CONFIG.persistChanges) {
        saveMutes(currentMutes);
    }
    
    // Obtener nombre del chat para notificación
    const chatName = getChatName(chatId);
    
    // Notificar
    if (notify) {
        notifySuccess(
            'Chat silenciado permanentemente', 
            `${chatName} no enviará más notificaciones`,
            { duration: 4000 }
        );
    }
    
    // Anunciar para accesibilidad
    announceChange(`Chat ${chatName} silenciado permanentemente`);
    
    console.log(`🔇 Chat silenciado permanentemente:`, {
        chatId,
        chatName
    });
    
    return muteData;
}

/**
 * Quita el silenciado de un chat o grupo
 * @param {string} chatId - ID del chat o grupo
 * @param {Object} options - Opciones adicionales
 */
export function unmuteChat(chatId, options = {}) {
    const { notify = MUTE_CONFIG.notifyChanges } = options;
    
    if (!chatId) {
        console.error('ID de chat requerido para unmute');
        return false;
    }
    
    const currentMutes = getStateSlice('mutes') || new Map();
    const existingMute = currentMutes.get(chatId);
    
    if (!existingMute) {
        console.log('Chat no estaba silenciado:', chatId);
        return false;
    }
    
    // Remover del estado
    currentMutes.delete(chatId);
    
    updateState({
        [`mutes`]: currentMutes
    });
    
    // Persistir
    if (MUTE_CONFIG.persistChanges) {
        saveMutes(currentMutes);
    }
    
    // Obtener nombre del chat para notificación
    const chatName = getChatName(chatId);
    
    // Notificar
    if (notify) {
        notifyInfo(
            'Silenciado removido', 
            `${chatName} volverá a enviar notificaciones`,
            { duration: 3000 }
        );
    }
    
    // Anunciar para accesibilidad
    announceChange(`Silenciado removido de ${chatName}`);
    
    console.log(`🔊 Chat dessilenciado:`, {
        chatId,
        chatName,
        previousMute: existingMute
    });
    
    return true;
}

// =========================
// FUNCIONES DE CONSULTA
// =========================

/**
 * Verifica si un chat está silenciado
 * @param {string} chatId - ID del chat o grupo
 * @returns {boolean} True si está silenciado
 */
export function isChatMuted(chatId) {
    if (!chatId) return false;
    
    const mutes = getStateSlice('mutes') || new Map();
    const mute = mutes.get(chatId);
    
    if (!mute || !mute.isActive) return false;
    
    // Si es permanente, está silenciado
    if (mute.type === 'permanent') return true;
    
    // Si es temporal, verificar si ha expirado
    if (mute.type === 'temporary') {
        const now = new Date();
        const expiresAt = new Date(mute.expiresAt);
        
        if (now >= expiresAt) {
            // Ha expirado, remover automáticamente
            unmuteChat(chatId, { notify: false });
            return false;
        }
        
        return true;
    }
    
    return false;
}

/**
 * Obtiene información detallada del mute de un chat
 * @param {string} chatId - ID del chat o grupo
 * @returns {Object|null} Información del mute o null si no está silenciado
 */
export function getMuteInfo(chatId) {
    if (!chatId) return null;
    
    const mutes = getStateSlice('mutes') || new Map();
    const mute = mutes.get(chatId);
    
    if (!mute || !mute.isActive) return null;
    
    const info = { ...mute };
    
    // Añadir información calculada
    if (mute.type === 'temporary') {
        const now = new Date();
        const expiresAt = new Date(mute.expiresAt);
        
        if (now >= expiresAt) {
            // Expirado
            info.isExpired = true;
            info.timeRemaining = 0;
        } else {
            // Activo
            info.isExpired = false;
            info.timeRemaining = expiresAt.getTime() - now.getTime();
            info.timeRemainingFormatted = formatTimeRemaining(info.timeRemaining);
        }
    }
    
    // Añadir nombre del chat
    info.chatName = getChatName(chatId);
    
    return info;
}

/**
 * Verifica si una notificación debe ser mostrada a pesar del mute
 * @param {string} chatId - ID del chat o grupo
 * @param {string} notificationType - Tipo de notificación ('mention', 'message', etc.)
 * @returns {boolean} True si debe mostrarse
 */
export function shouldOverrideMute(chatId, notificationType) {
    if (!isChatMuted(chatId)) return true;
    
    const muteInfo = getMuteInfo(chatId);
    if (!muteInfo) return true;
    
    // Los mutes permanentes nunca permiten override
    if (muteInfo.type === 'permanent') return false;
    
    // Solo las menciones pueden hacer override si está habilitado
    if (notificationType === 'mention' && muteInfo.allowMentionOverride) {
        const mentionOverrideEnabled = getStateSlice('settings.notifications.mentionOverride');
        return mentionOverrideEnabled;
    }
    
    return false;
}

/**
 * Obtiene todos los chats silenciados
 * @returns {Array} Array de información de mutes
 */
export function getAllMutedChats() {
    const mutes = getStateSlice('mutes') || new Map();
    const mutedChats = [];
    
    for (const [chatId, mute] of mutes) {
        if (mute.isActive) {
            const muteInfo = getMuteInfo(chatId);
            if (muteInfo && !muteInfo.isExpired) {
                mutedChats.push(muteInfo);
            }
        }
    }
    
    return mutedChats.sort((a, b) => {
        // Permanentes primero, luego por tiempo restante
        if (a.type === 'permanent' && b.type !== 'permanent') return -1;
        if (b.type === 'permanent' && a.type !== 'permanent') return 1;
        
        if (a.type === 'temporary' && b.type === 'temporary') {
            return a.timeRemaining - b.timeRemaining;
        }
        
        return a.chatName.localeCompare(b.chatName);
    });
}

// =========================
// UTILIDADES DE FORMATO Y HELPERS
// =========================

/**
 * Formatea el tiempo restante de un mute temporal
 * @param {number} timeRemainingMs - Tiempo restante en milisegundos
 * @returns {string} Tiempo formateado legible
 */
export function formatTimeRemaining(timeRemainingMs) {
    if (timeRemainingMs <= 0) return 'Expirado';
    
    const seconds = Math.floor(timeRemainingMs / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);
    
    if (days > 0) {
        return `${days} día${days > 1 ? 's' : ''}`;
    } else if (hours > 0) {
        return `${hours} hora${hours > 1 ? 's' : ''}`;
    } else if (minutes > 0) {
        return `${minutes} minuto${minutes > 1 ? 's' : ''}`;
    } else {
        return `${seconds} segundo${seconds > 1 ? 's' : ''}`;
    }
}

/**
 * Obtiene el nombre de un chat o grupo para mostrar
 * @param {string} chatId - ID del chat o grupo
 * @returns {string} Nombre del chat
 */
function getChatName(chatId) {
    // Intentar obtener nombre del chat privado
    const chat = getStateSlice(`chats.${chatId}`);
    if (chat) {
        return chat.name || 'Chat privado';
    }
    
    // Intentar obtener nombre del grupo
    const group = getStateSlice(`groups.${chatId}`);
    if (group) {
        return group.name || 'Grupo';
    }
    
    // Nombre genérico
    return `Chat ${chatId.substring(0, 8)}`;
}

/**
 * Convierte duración legible a milisegundos
 * @param {string} duration - Duración legible ('1 hour', '30 minutes', etc.)
 * @returns {number} Milisegundos
 */
export function parseDuration(duration) {
    const durationLower = duration.toLowerCase().trim();
    
    // Buscar coincidencia exacta primero
    for (const [key, ms] of Object.entries(MUTE_DURATIONS)) {
        if (MUTE_DURATION_LABELS[key].toLowerCase() === durationLower) {
            return ms;
        }
    }
    
    // Parsing manual para duraciones personalizadas
    const match = durationLower.match(/(\d+)\s*(minute|min|hour|h|day|d|week|w|month)s?/);
    if (match) {
        const value = parseInt(match[1]);
        const unit = match[2];
        
        switch (unit) {
            case 'minute':
            case 'min':
                return value * 60 * 1000;
            case 'hour':
            case 'h':
                return value * 60 * 60 * 1000;
            case 'day':
            case 'd':
                return value * 24 * 60 * 60 * 1000;
            case 'week':
            case 'w':
                return value * 7 * 24 * 60 * 60 * 1000;
            case 'month':
                return value * 30 * 24 * 60 * 60 * 1000;
        }
    }
    
    return 0;
}

// =========================
// LIMPIEZA AUTOMÁTICA
// =========================

/**
 * Limpia mutes expirados automáticamente
 */
function cleanupExpiredMutes() {
    const mutes = getStateSlice('mutes') || new Map();
    let cleanedCount = 0;
    
    for (const [chatId, mute] of mutes) {
        if (mute.type === 'temporary') {
            const now = new Date();
            const expiresAt = new Date(mute.expiresAt);
            
            if (now >= expiresAt) {
                mutes.delete(chatId);
                cleanedCount++;
                console.log(`🧹 Mute expirado limpiado: ${chatId}`);
            }
        }
    }
    
    if (cleanedCount > 0) {
        updateState({ [`mutes`]: mutes });
        
        if (MUTE_CONFIG.persistChanges) {
            saveMutes(mutes);
        }
        
        console.log(`🧹 ${cleanedCount} mutes expirados limpiados`);
    }
}

/**
 * Inicia la limpieza automática de mutes expirados
 */
function startAutoCleanup() {
    if (cleanupInterval) {
        clearInterval(cleanupInterval);
    }
    
    // Limpiar cada 5 minutos
    cleanupInterval = setInterval(cleanupExpiredMutes, 5 * 60 * 1000);
    
    console.log('🧹 Limpieza automática de mutes iniciada');
}

/**
 * Detiene la limpieza automática
 */
function stopAutoCleanup() {
    if (cleanupInterval) {
        clearInterval(cleanupInterval);
        cleanupInterval = null;
        console.log('🧹 Limpieza automática de mutes detenida');
    }
}

// =========================
// FUNCIONES DE CONFIGURACIÓN
// =========================

/**
 * Configura el sistema de mutes
 * @param {Object} options - Opciones de configuración
 */
export function configureMutes(options) {
    Object.assign(MUTE_CONFIG, options);
    
    // Reiniciar limpieza automática si cambió la configuración
    if (MUTE_CONFIG.autoCleanupExpired) {
        startAutoCleanup();
    } else {
        stopAutoCleanup();
    }
    
    console.log('🔧 Configuración de mutes actualizada:', MUTE_CONFIG);
}

/**
 * Obtiene la configuración actual de mutes
 * @returns {Object} Configuración actual
 */
export function getMutesConfig() {
    return { ...MUTE_CONFIG };
}

/**
 * Obtiene estadísticas del sistema de mutes
 * @returns {Object} Estadísticas
 */
export function getMutesStats() {
    const mutes = getStateSlice('mutes') || new Map();
    const stats = {
        total: mutes.size,
        temporary: 0,
        permanent: 0,
        expired: 0,
        active: 0
    };
    
    for (const [_, mute] of mutes) {
        if (mute.type === 'temporary') {
            stats.temporary++;
            
            const now = new Date();
            const expiresAt = new Date(mute.expiresAt);
            
            if (now >= expiresAt) {
                stats.expired++;
            } else {
                stats.active++;
            }
        } else if (mute.type === 'permanent') {
            stats.permanent++;
            stats.active++;
        }
    }
    
    return stats;
}

// =========================
// FUNCIONES DE IMPORTACIÓN/EXPORTACIÓN
// =========================

/**
 * Exporta la configuración de mutes
 * @returns {Object} Configuración exportada
 */
export function exportMutes() {
    const mutes = getStateSlice('mutes') || new Map();
    const exportData = {
        version: '1.0',
        timestamp: new Date().toISOString(),
        mutes: {}
    };
    
    for (const [chatId, mute] of mutes) {
        exportData.mutes[chatId] = mute;
    }
    
    return exportData;
}

/**
 * Importa configuración de mutes
 * @param {Object} importData - Datos a importar
 * @returns {boolean} Éxito de la importación
 */
export function importMutes(importData) {
    try {
        if (!importData.mutes || typeof importData.mutes !== 'object') {
            throw new Error('Formato de datos inválido');
        }
        
        const mutesMap = new Map();
        
        for (const [chatId, mute] of Object.entries(importData.mutes)) {
            // Validar estructura del mute
            if (mute.type && mute.createdAt) {
                mutesMap.set(chatId, mute);
            }
        }
        
        updateState({ [`mutes`]: mutesMap });
        
        if (MUTE_CONFIG.persistChanges) {
            saveMutes(mutesMap);
        }
        
        console.log(`✅ ${mutesMap.size} mutes importados correctamente`);
        return true;
        
    } catch (error) {
        console.error('Error importando mutes:', error);
        return false;
    }
}

// =========================
// INICIALIZACIÓN
// =========================

/**
 * Inicializa el sistema de mutes
 */
export function initMutes() {
    console.log('🔇 Inicializando sistema de mutes...');
    
    // Limpiar mutes expirados una vez al inicio
    setTimeout(cleanupExpiredMutes, 1000);
    
    // Iniciar limpieza automática si está habilitada
    if (MUTE_CONFIG.autoCleanupExpired) {
        startAutoCleanup();
    }
    
    // Configurar limpieza al cerrar la aplicación
    window.addEventListener('beforeunload', stopAutoCleanup);
    
    console.log('✅ Sistema de mutes inicializado');
    console.log('Configuración:', MUTE_CONFIG);
    
    // Mostrar estadísticas iniciales
    const stats = getMutesStats();
    console.log('Estadísticas de mutes:', stats);
}

// Debug global
if (typeof window !== 'undefined') {
    window.__MUTES_DEBUG__ = {
        mute: muteChat,
        unmute: unmuteChat,
        check: isChatMuted,
        getInfo: getMuteInfo,
        getAll: getAllMutedChats,
        stats: getMutesStats,
        config: getMutesConfig,
        cleanup: cleanupExpiredMutes
    };
}

console.log('Módulo mutes.js cargado correctamente');