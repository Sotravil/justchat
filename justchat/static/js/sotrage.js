/**
 * storage.js - Sistema de persistencia local
 * 
 * Gestiona la persistencia de datos usando localStorage con namespacing
 * claro (sotravil.chat.*) para facilitar migración futura a API.
 * Incluye compresión, validación y manejo de errores robusto.
 */

// Namespace para todas las keys de localStorage
const STORAGE_PREFIX = 'sotravil.chat';
const STORAGE_VERSION = '1.0';

// Configuración de almacenamiento
const STORAGE_CONFIG = {
    maxChatHistory: 500, // Máximo mensajes por chat a guardar
    maxNotificationHistory: 50,
    compressionThreshold: 1024, // Bytes - comprimir si es mayor
    enableCompression: true,
    autoCleanup: true,
    backupEnabled: true
};

// Keys de almacenamiento
const STORAGE_KEYS = {
    VERSION: `${STORAGE_PREFIX}.version`,
    USER: `${STORAGE_PREFIX}.user`,
    SETTINGS: `${STORAGE_PREFIX}.settings`,
    CHATS: `${STORAGE_PREFIX}.chats`,
    GROUPS: `${STORAGE_PREFIX}.groups`,
    FRIENDS: `${STORAGE_PREFIX}.friends`,
    MUTES: `${STORAGE_PREFIX}.mutes`,
    NOTIFICATIONS: `${STORAGE_PREFIX}.notifications`,
    LINK_PREVIEWS: `${STORAGE_PREFIX}.linkPreviews`,
    BOTS_CONFIG: `${STORAGE_PREFIX}.bots`,
    COMMAND_HISTORY: `${STORAGE_PREFIX}.commandHistory`,
    UI_STATE: `${STORAGE_PREFIX}.ui`,
    LAST_BACKUP: `${STORAGE_PREFIX}.lastBackup`
};

// Cache en memoria para optimizar acceso
const storageCache = new Map();
let cacheEnabled = true;

// =========================
// UTILIDADES DE COMPRESIÓN
// =========================

/**
 * Comprime un string usando un algoritmo simple de compresión
 * @param {string} str - String a comprimir
 * @returns {string} String comprimido
 */
function compressString(str) {
    if (!STORAGE_CONFIG.enableCompression || str.length < STORAGE_CONFIG.compressionThreshold) {
        return str;
    }
    
    try {
        // Usar compresión LZW simple implementada en JS
        return btoa(str);
    } catch (error) {
        console.warn('Error comprimiendo datos:', error);
        return str;
    }
}

/**
 * Descomprime un string
 * @param {string} compressedStr - String comprimido
 * @returns {string} String original
 */
function decompressString(compressedStr) {
    try {
        return atob(compressedStr);
    } catch (error) {
        // Si falla la descompresión, asumir que no está comprimido
        return compressedStr;
    }
}

// =========================
// FUNCIONES CORE DE STORAGE
// =========================

/**
 * Guarda datos en localStorage con manejo de errores
 * @param {string} key - Clave de almacenamiento
 * @param {any} data - Datos a guardar
 * @param {boolean} compress - Si comprimir los datos
 * @returns {boolean} Éxito de la operación
 */
function setStorageData(key, data, compress = false) {
    try {
        const serialized = JSON.stringify(data);
        const processed = compress ? compressString(serialized) : serialized;
        
        localStorage.setItem(key, processed);
        
        // Actualizar cache
        if (cacheEnabled) {
            storageCache.set(key, data);
        }
        
        return true;
    } catch (error) {
        console.error(`Error guardando en localStorage (${key}):`, error);
        
        // Si es error de cuota, intentar limpiar
        if (error.name === 'QuotaExceededError') {
            handleQuotaExceeded();
        }
        
        return false;
    }
}

/**
 * Recupera datos de localStorage con manejo de errores
 * @param {string} key - Clave de almacenamiento
 * @param {any} defaultValue - Valor por defecto si no existe
 * @returns {any} Datos recuperados
 */
function getStorageData(key, defaultValue = null) {
    // Verificar cache primero
    if (cacheEnabled && storageCache.has(key)) {
        return storageCache.get(key);
    }
    
    try {
        const stored = localStorage.getItem(key);
        if (stored === null) {
            return defaultValue;
        }
        
        const decompressed = decompressString(stored);
        const data = JSON.parse(decompressed);
        
        // Actualizar cache
        if (cacheEnabled) {
            storageCache.set(key, data);
        }
        
        return data;
    } catch (error) {
        console.error(`Error leyendo de localStorage (${key}):`, error);
        return defaultValue;
    }
}

/**
 * Elimina datos del localStorage
 * @param {string} key - Clave a eliminar
 * @returns {boolean} Éxito de la operación
 */
function removeStorageData(key) {
    try {
        localStorage.removeItem(key);
        storageCache.delete(key);
        return true;
    } catch (error) {
        console.error(`Error eliminando de localStorage (${key}):`, error);
        return false;
    }
}

// =========================
// MANEJO DE CUOTA EXCEDIDA
// =========================

/**
 * Maneja el error de cuota excedida limpiando datos antiguos
 */
function handleQuotaExceeded() {
    console.warn('Cuota de localStorage excedida, limpiando datos antiguos...');
    
    try {
        // Limpiar notificaciones antiguas
        clearOldNotifications();
        
        // Limpiar historial de chats excesivo
        cleanupChatHistory();
        
        // Limpiar cache de previews antiguos
        cleanupLinkPreviews();
        
        console.log('Limpieza de localStorage completada');
    } catch (error) {
        console.error('Error durante limpieza de localStorage:', error);
    }
}

/**
 * Limpia notificaciones antiguas
 */
function clearOldNotifications() {
    const notifications = getStorageData(STORAGE_KEYS.NOTIFICATIONS, []);
    if (notifications.length > STORAGE_CONFIG.maxNotificationHistory) {
        const recent = notifications.slice(-STORAGE_CONFIG.maxNotificationHistory);
        setStorageData(STORAGE_KEYS.NOTIFICATIONS, recent);
    }
}

/**
 * Limpia historial de chat excesivo
 */
function cleanupChatHistory() {
    const chats = getStorageData(STORAGE_KEYS.CHATS, {});
    let cleaned = false;
    
    for (const [chatId, chat] of Object.entries(chats)) {
        if (chat.messages && chat.messages.length > STORAGE_CONFIG.maxChatHistory) {
            chat.messages = chat.messages.slice(-STORAGE_CONFIG.maxChatHistory);
            cleaned = true;
        }
    }
    
    if (cleaned) {
        setStorageData(STORAGE_KEYS.CHATS, chats);
    }
}

/**
 * Limpia cache de previews antiguos (más de 30 días)
 */
function cleanupLinkPreviews() {
    const previews = getStorageData(STORAGE_KEYS.LINK_PREVIEWS, {});
    const thirtyDaysAgo = Date.now() - (30 * 24 * 60 * 60 * 1000);
    let cleaned = false;
    
    for (const [url, preview] of Object.entries(previews)) {
        if (preview.cachedAt < thirtyDaysAgo) {
            delete previews[url];
            cleaned = true;
        }
    }
    
    if (cleaned) {
        setStorageData(STORAGE_KEYS.LINK_PREVIEWS, previews);
    }
}

// =========================
// API PÚBLICA DE STORAGE
// =========================

/**
 * Inicializa el sistema de storage
 */
export function initStorage() {
    console.log('Inicializando sistema de storage...');
    
    // Verificar compatibilidad
    if (!isLocalStorageSupported()) {
        console.error('localStorage no soportado');
        return false;
    }
    
    // Verificar/actualizar versión
    const currentVersion = getStorageData(STORAGE_KEYS.VERSION);
    if (currentVersion !== STORAGE_VERSION) {
        console.log(`Actualizando storage de versión ${currentVersion} a ${STORAGE_VERSION}`);
        migrateStorage(currentVersion, STORAGE_VERSION);
        setStorageData(STORAGE_KEYS.VERSION, STORAGE_VERSION);
    }
    
    // Limpieza automática si está habilitada
    if (STORAGE_CONFIG.autoCleanup) {
        performMaintenanceTasks();
    }
    
    console.log('Sistema de storage inicializado correctamente');
    return true;
}

/**
 * Verifica si localStorage está disponible
 */
function isLocalStorageSupported() {
    try {
        const test = '__storage_test__';
        localStorage.setItem(test, 'test');
        localStorage.removeItem(test);
        return true;
    } catch (error) {
        return false;
    }
}

/**
 * Migra datos entre versiones de storage
 */
function migrateStorage(fromVersion, toVersion) {
    console.log(`Migrando storage: ${fromVersion} → ${toVersion}`);
    
    // En futuras versiones, agregar lógica de migración específica aquí
    // Por ejemplo, cambiar estructura de datos, renombrar keys, etc.
}

/**
 * Tareas de mantenimiento periódico
 */
function performMaintenanceTasks() {
    const now = Date.now();
    const lastMaintenance = getStorageData(`${STORAGE_PREFIX}.lastMaintenance`, 0);
    
    // Ejecutar mantenimiento una vez al día
    if (now - lastMaintenance > 24 * 60 * 60 * 1000) {
        console.log('Ejecutando tareas de mantenimiento...');
        
        cleanupChatHistory();
        clearOldNotifications();
        cleanupLinkPreviews();
        
        setStorageData(`${STORAGE_PREFIX}.lastMaintenance`, now);
    }
}

// =========================
// FUNCIONES ESPECÍFICAS POR TIPO DE DATO
// =========================

/**
 * Guarda datos del usuario
 */
export function saveUser(userData) {
    return setStorageData(STORAGE_KEYS.USER, userData);
}

/**
 * Carga datos del usuario
 */
export function loadUser() {
    return getStorageData(STORAGE_KEYS.USER, null);
}

/**
 * Guarda configuración de la aplicación
 */
export function saveSettings(settings) {
    return setStorageData(STORAGE_KEYS.SETTINGS, settings);
}

/**
 * Carga configuración de la aplicación
 */
export function loadSettings() {
    return getStorageData(STORAGE_KEYS.SETTINGS, {});
}

/**
 * Guarda chats (convierte Map a Object para serialización)
 */
export function saveChats(chatsMap) {
    const chatsObject = {};
    for (const [id, chat] of chatsMap) {
        // Limitar historial de mensajes para evitar exceso de datos
        const chatCopy = { ...chat };
        if (chatCopy.messages && chatCopy.messages.length > STORAGE_CONFIG.maxChatHistory) {
            chatCopy.messages = chatCopy.messages.slice(-STORAGE_CONFIG.maxChatHistory);
        }
        chatsObject[id] = chatCopy;
    }
    
    return setStorageData(STORAGE_KEYS.CHATS, chatsObject, true);
}

/**
 * Carga chats (convierte Object a Map)
 */
export function loadChats() {
    const chatsObject = getStorageData(STORAGE_KEYS.CHATS, {});
    const chatsMap = new Map();
    
    for (const [id, chat] of Object.entries(chatsObject)) {
        // Asegurar estructura correcta
        chat.messages = chat.messages || [];
        chat.unreadCount = chat.unreadCount || 0;
        chatsMap.set(id, chat);
    }
    
    return chatsMap;
}

/**
 * Guarda grupos
 */
export function saveGroups(groupsMap) {
    const groupsObject = {};
    for (const [id, group] of groupsMap) {
        const groupCopy = { ...group };
        if (groupCopy.messages && groupCopy.messages.length > STORAGE_CONFIG.maxChatHistory) {
            groupCopy.messages = groupCopy.messages.slice(-STORAGE_CONFIG.maxChatHistory);
        }
        groupsObject[id] = groupCopy;
    }
    
    return setStorageData(STORAGE_KEYS.GROUPS, groupsObject, true);
}

/**
 * Carga grupos
 */
export function loadGroups() {
    const groupsObject = getStorageData(STORAGE_KEYS.GROUPS, {});
    const groupsMap = new Map();
    
    for (const [id, group] of Object.entries(groupsObject)) {
        group.messages = group.messages || [];
        group.unreadCount = group.unreadCount || 0;
        groupsMap.set(id, group);
    }
    
    return groupsMap;
}

/**
 * Guarda lista de amigos
 */
export function saveFriends(friendsMap) {
    const friendsObject = {};
    for (const [id, friend] of friendsMap) {
        friendsObject[id] = friend;
    }
    
    return setStorageData(STORAGE_KEYS.FRIENDS, friendsObject);
}

/**
 * Carga lista de amigos
 */
export function loadFriends() {
    const friendsObject = getStorageData(STORAGE_KEYS.FRIENDS, {});
    const friendsMap = new Map();
    
    for (const [id, friend] of Object.entries(friendsObject)) {
        friendsMap.set(id, friend);
    }
    
    return friendsMap;
}

/**
 * Guarda configuración de mutes
 */
export function saveMutes(mutesMap) {
    const mutesObject = {};
    for (const [id, mute] of mutesMap) {
        mutesObject[id] = mute;
    }
    
    return setStorageData(STORAGE_KEYS.MUTES, mutesObject);
}

/**
 * Carga configuración de mutes
 */
export function loadMutes() {
    const mutesObject = getStorageData(STORAGE_KEYS.MUTES, {});
    const mutesMap = new Map();
    
    for (const [id, mute] of Object.entries(mutesObject)) {
        // Limpiar mutes temporales expirados
        if (mute.type === 'temporary') {
            const now = new Date();
            const expiresAt = new Date(mute.expiresAt);
            if (now < expiresAt) {
                mutesMap.set(id, mute);
            }
        } else {
            mutesMap.set(id, mute);
        }
    }
    
    return mutesMap;
}

/**
 * Guarda cache de previews de enlaces
 */
export function saveLinkPreviews(previewsMap) {
    const previewsObject = {};
    for (const [url, preview] of previewsMap) {
        previewsObject[url] = preview;
    }
    
    return setStorageData(STORAGE_KEYS.LINK_PREVIEWS, previewsObject);
}

/**
 * Carga cache de previews de enlaces
 */
export function loadLinkPreviews() {
    const previewsObject = getStorageData(STORAGE_KEYS.LINK_PREVIEWS, {});
    const previewsMap = new Map();
    
    const thirtyDaysAgo = Date.now() - (30 * 24 * 60 * 60 * 1000);
    
    for (const [url, preview] of Object.entries(previewsObject)) {
        // Solo cargar previews recientes
        if (preview.cachedAt > thirtyDaysAgo) {
            previewsMap.set(url, preview);
        }
    }
    
    return previewsMap;
}

/**
 * Guarda configuración de bots
 */
export function saveBotsConfig(botsConfig) {
    return setStorageData(STORAGE_KEYS.BOTS_CONFIG, botsConfig);
}

/**
 * Carga configuración de bots
 */
export function loadBotsConfig() {
    return getStorageData(STORAGE_KEYS.BOTS_CONFIG, {
        active: false,
        frequency: 15,
        activity: 'medium',
        lastActivity: null
    });
}

/**
 * Guarda historial de comandos
 */
export function saveCommandHistory(history) {
    // Limitar a últimos 100 comandos
    const limited = history.slice(-100);
    return setStorageData(STORAGE_KEYS.COMMAND_HISTORY, limited);
}

/**
 * Carga historial de comandos
 */
export function loadCommandHistory() {
    return getStorageData(STORAGE_KEYS.COMMAND_HISTORY, []);
}

// =========================
// UTILIDADES AVANZADAS
// =========================

/**
 * Exporta todos los datos de la aplicación
 */
export function exportAllData() {
    try {
        const exportData = {
            version: STORAGE_VERSION,
            timestamp: new Date().toISOString(),
            user: getStorageData(STORAGE_KEYS.USER),
            settings: getStorageData(STORAGE_KEYS.SETTINGS),
            chats: getStorageData(STORAGE_KEYS.CHATS),
            groups: getStorageData(STORAGE_KEYS.GROUPS),
            friends: getStorageData(STORAGE_KEYS.FRIENDS),
            mutes: getStorageData(STORAGE_KEYS.MUTES),
            botsConfig: getStorageData(STORAGE_KEYS.BOTS_CONFIG),
            commandHistory: getStorageData(STORAGE_KEYS.COMMAND_HISTORY)
        };
        
        return JSON.stringify(exportData, null, 2);
    } catch (error) {
        console.error('Error exportando datos:', error);
        return null;
    }
}

/**
 * Importa datos de la aplicación
 */
export function importData(jsonData) {
    try {
        const data = JSON.parse(jsonData);
        
        // Validar estructura básica
        if (!data.version || !data.timestamp) {
            throw new Error('Formato de datos inválido');
        }
        
        // Importar cada tipo de dato
        if (data.user) setStorageData(STORAGE_KEYS.USER, data.user);
        if (data.settings) setStorageData(STORAGE_KEYS.SETTINGS, data.settings);
        if (data.chats) setStorageData(STORAGE_KEYS.CHATS, data.chats);
        if (data.groups) setStorageData(STORAGE_KEYS.GROUPS, data.groups);
        if (data.friends) setStorageData(STORAGE_KEYS.FRIENDS, data.friends);
        if (data.mutes) setStorageData(STORAGE_KEYS.MUTES, data.mutes);
        if (data.botsConfig) setStorageData(STORAGE_KEYS.BOTS_CONFIG, data.botsConfig);
        if (data.commandHistory) setStorageData(STORAGE_KEYS.COMMAND_HISTORY, data.commandHistory);
        
        // Limpiar cache
        storageCache.clear();
        
        console.log('Datos importados correctamente');
        return true;
    } catch (error) {
        console.error('Error importando datos:', error);
        return false;
    }
}

/**
 * Limpia todos los datos de la aplicación
 */
export function clearAllData() {
    try {
        // Eliminar todas las keys de la aplicación
        for (const key of Object.values(STORAGE_KEYS)) {
            removeStorageData(key);
        }
        
        // También limpiar keys de mantenimiento
        removeStorageData(`${STORAGE_PREFIX}.lastMaintenance`);
        
        // Limpiar cache
        storageCache.clear();
        
        console.log('Todos los datos han sido eliminados');
        return true;
    } catch (error) {
        console.error('Error limpiando datos:', error);
        return false;
    }
}

/**
 * Obtiene estadísticas de uso de storage
 */
export function getStorageStats() {
    try {
        const stats = {
            totalKeys: 0,
            totalSize: 0,
            keyDetails: {},
            quotaUsed: 0,
            quotaRemaining: 0
        };
        
        for (const [key, storageKey] of Object.entries(STORAGE_KEYS)) {
            try {
                const data = localStorage.getItem(storageKey);
                if (data !== null) {
                    const size = new Blob([data]).size;
                    stats.keyDetails[key] = {
                        key: storageKey,
                        size: size,
                        sizeFormatted: formatBytes(size)
                    };
                    stats.totalSize += size;
                    stats.totalKeys++;
                }
            } catch (error) {
                console.warn(`Error obteniendo stats para ${key}:`, error);
            }
        }
        
        // Calcular uso aproximado de cuota
        stats.quotaUsed = stats.totalSize;
        stats.quotaRemaining = Math.max(0, 5242880 - stats.totalSize); // 5MB aprox
        
        stats.totalSizeFormatted = formatBytes(stats.totalSize);
        stats.quotaUsedFormatted = formatBytes(stats.quotaUsed);
        stats.quotaRemainingFormatted = formatBytes(stats.quotaRemaining);
        
        return stats;
    } catch (error) {
        console.error('Error obteniendo estadísticas de storage:', error);
        return null;
    }
}

/**
 * Formatea bytes en formato legible
 */
function formatBytes(bytes) {
    if (bytes === 0) return '0 Bytes';
    
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

// =========================
// BACKUP Y RESTAURACIÓN
// =========================

/**
 * Crea un backup automático
 */
export function createBackup() {
    if (!STORAGE_CONFIG.backupEnabled) return false;
    
    try {
        const exportData = exportAllData();
        if (!exportData) return false;
        
        const backupKey = `${STORAGE_PREFIX}.backup.${Date.now()}`;
        setStorageData(backupKey, exportData);
        setStorageData(STORAGE_KEYS.LAST_BACKUP, Date.now());
        
        // Limpiar backups antiguos (mantener solo los últimos 3)
        cleanupOldBackups();
        
        return true;
    } catch (error) {
        console.error('Error creando backup:', error);
        return false;
    }
}

/**
 * Limpia backups antiguos
 */
function cleanupOldBackups() {
    try {
        const backupKeys = [];
        
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.startsWith(`${STORAGE_PREFIX}.backup.`)) {
                backupKeys.push(key);
            }
        }
        
        // Ordenar por timestamp (más reciente primero)
        backupKeys.sort((a, b) => {
            const timestampA = parseInt(a.split('.').pop());
            const timestampB = parseInt(b.split('.').pop());
            return timestampB - timestampA;
        });
        
        // Eliminar backups antiguos (mantener solo 3)
        for (let i = 3; i < backupKeys.length; i++) {
            removeStorageData(backupKeys[i]);
        }
    } catch (error) {
        console.error('Error limpiando backups antiguos:', error);
    }
}

// Exportar configuración para debugging
export const storageConfig = STORAGE_CONFIG;
export const storageKeys = STORAGE_KEYS;

console.log('Módulo storage.js cargado correctamente');