/**
 * chat.js - Lógica central de mensajería y chat
 * 
 * Maneja envío/recepción de mensajes, replies, menciones, comandos,
 * estados de mensajes, tipos de mensajes y toda la lógica de chat.
 * Integra con el sistema de comandos, notificaciones y hooks.
 */

import { 
    addMessage, 
    setActiveChat, 
    setActiveGroup, 
    setReplyingTo, 
    getChatById, 
    getGroupById, 
    getStateSlice,
    updateState
} from './state.js';

import { 
    isCommand, 
    parseCommand, 
    hasMentions, 
    extractMentions, 
    getMentionedUserIds,
    addToCommandHistory 
} from './commands.js';

import { 
    detectAndPreviewLinks 
} from './link-preview.mock.js';

import { 
    processMediaFile 
} from './media.mock.js';

import { 
    handleNewMessage 
} from './notifications.js';

import { 
    emitMessage, 
    emitGroupMessage, 
    emitTyping, 
    emitMessageRead, 
    emitMessageReply,
    emitMessageDelete 
} from './hooks.js';

import { announceToScreenReader } from './accessibility.js';

// Configuración del sistema de chat
const CHAT_CONFIG = {
    maxMessageLength: 4000,
    maxAttachments: 5,
    enableTypingIndicator: true,
    typingTimeout: 3000, // ms
    enableLinkPreviews: true,
    enableMessageReactions: true,
    enableMessageEditing: false, // No implementado en esta versión
    enableMessageDeletion: true,
    autoMarkAsRead: true,
    messageRetryAttempts: 3,
    messageTimeout: 10000 // ms
};

// Tipos de mensaje soportados
const MESSAGE_TYPES = {
    TEXT: 'text',
    IMAGE: 'image',
    VIDEO: 'video',
    AUDIO: 'audio',
    FILE: 'file',
    SYSTEM: 'system',
    ACTION: 'action', // Para comandos /me
    COMMAND_RESULT: 'command_result'
};

// Estados de mensaje
const MESSAGE_STATUS = {
    SENDING: 'sending',
    SENT: 'sent',
    DELIVERED: 'delivered',
    READ: 'read',
    FAILED: 'failed'
};

// Cache de estados de escritura
const typingStates = new Map();

// Timers para limpiar estados de escritura
const typingTimers = new Map();

// Cola de mensajes pendientes
const messagePendingQueue = new Map();

// =========================
// ENVÍO DE MENSAJES
// =========================

/**
 * Envía un mensaje de texto
 * @param {string} text - Contenido del mensaje
 * @param {Object} options - Opciones adicionales
 * @returns {Promise<Object>} Mensaje enviado
 */
export async function sendTextMessage(text, options = {}) {
    const {
        chatId = getStateSlice('ui.activeChat'),
        groupId = getStateSlice('ui.activeGroup'),
        replyTo = getStateSlice('ui.replyingTo'),
        type = MESSAGE_TYPES.TEXT,
        attachments = []
    } = options;
    
    // Validar entrada
    if (!text || text.trim().length === 0) {
        throw new Error('El mensaje no puede estar vacío');
    }
    
    if (text.length > CHAT_CONFIG.maxMessageLength) {
        throw new Error(`El mensaje no puede exceder ${CHAT_CONFIG.maxMessageLength} caracteres`);
    }
    
    const targetChatId = chatId || groupId;
    if (!targetChatId) {
        throw new Error('No hay chat activo');
    }
    
    // Verificar si es un comando
    if (isCommand(text)) {
        return await handleCommand(text, targetChatId);
    }
    
    // Limpiar estado de reply si existe
    if (replyTo) {
        setReplyingTo(null);
    }
    
    // Crear mensaje
    const currentUser = getStateSlice('user');
    const messageData = {
        senderId: currentUser.id,
        senderName: currentUser.displayName || currentUser.username,
        text: text.trim(),
        type,
        replyTo,
        attachments,
        mentions: hasMentions(text) ? getMentionedUserIds(text) : [],
        timestamp: new Date().toISOString(),
        status: MESSAGE_STATUS.SENDING
    };
    
    // Detectar previews de enlaces si están habilitados
    if (CHAT_CONFIG.enableLinkPreviews) {
        try {
            const previews = await detectAndPreviewLinks(text, { maxPreviews: 2 });
            if (previews.length > 0) {
                messageData.linkPreviews = previews;
            }
        } catch (error) {
            console.warn('Error generando previews de enlaces:', error);
        }
    }
    
    // Añadir mensaje al estado local inmediatamente
    const message = addMessage(targetChatId, messageData);
    
    // Emitir hooks según tipo de chat
    const isGroup = getStateSlice(`groups.${targetChatId}`) !== undefined;
    if (isGroup) {
        emitGroupMessage({
            ...messageData,
            groupId: targetChatId
        });
    } else {
        emitMessage({
            ...messageData,
            chatId: targetChatId
        });
    }
    
    // Simular proceso de envío
    await simulateMessageSending(message.id, targetChatId);
    
    // Notificar a usuarios mencionados
    if (messageData.mentions.length > 0) {
        await handleMentions(message, targetChatId);
    }
    
    // Limpiar estado de escritura
    clearTypingState(targetChatId);
    
    console.log('💬 Mensaje enviado:', {
        chatId: targetChatId,
        type: message.type,
        hasAttachments: message.attachments.length > 0,
        hasMentions: message.mentions.length > 0,
        hasLinkPreviews: message.linkPreviews ? message.linkPreviews.length : 0
    });
    
    return message;
}

/**
 * Simula el proceso de envío de mensaje con estados
 * @param {string} messageId - ID del mensaje
 * @param {string} chatId - ID del chat
 */
async function simulateMessageSending(messageId, chatId) {
    try {
        // Añadir a cola de pendientes
        messagePendingQueue.set(messageId, Date.now());
        
        // Simular delay de red
        await new Promise(resolve => setTimeout(resolve, 200 + Math.random() * 300));
        
        // Actualizar a estado "sent"
        updateMessageStatus(messageId, chatId, MESSAGE_STATUS.SENT);
        
        // Simular entrega
        setTimeout(() => {
            updateMessageStatus(messageId, chatId, MESSAGE_STATUS.DELIVERED);
        }, 100 + Math.random() * 200);
        
        // Simular lectura (solo en chats privados)
        const isGroup = getStateSlice(`groups.${chatId}`) !== undefined;
        if (!isGroup) {
            setTimeout(() => {
                updateMessageStatus(messageId, chatId, MESSAGE_STATUS.READ);
            }, 500 + Math.random() * 1500);
        }
        
        // Remover de cola de pendientes
        messagePendingQueue.delete(messageId);
        
    } catch (error) {
        console.error('Error simulando envío:', error);
        updateMessageStatus(messageId, chatId, MESSAGE_STATUS.FAILED);
        messagePendingQueue.delete(messageId);
    }
}

/**
 * Actualiza el estado de un mensaje
 * @param {string} messageId - ID del mensaje
 * @param {string} chatId - ID del chat
 * @param {string} status - Nuevo estado
 */
function updateMessageStatus(messageId, chatId, status) {
    const chat = getChatById(chatId) || getGroupById(chatId);
    if (!chat) return;
    
    const message = chat.messages.find(msg => msg.id === messageId);
    if (message) {
        message.status = status;
        
        // Emitir evento para actualización de UI
        document.dispatchEvent(new CustomEvent('messageStatusUpdate', {
            detail: { messageId, chatId, status }
        }));
    }
}

// =========================
// MENSAJES CON ARCHIVOS
// =========================

/**
 * Envía un mensaje con archivos adjuntos
 * @param {Array} files - Archivos a adjuntar
 * @param {string} text - Texto opcional del mensaje
 * @param {Object} options - Opciones adicionales
 * @returns {Promise<Object>} Mensaje enviado
 */
export async function sendMediaMessage(files, text = '', options = {}) {
    if (!files || files.length === 0) {
        throw new Error('No se han proporcionado archivos');
    }
    
    if (files.length > CHAT_CONFIG.maxAttachments) {
        throw new Error(`Máximo ${CHAT_CONFIG.maxAttachments} archivos por mensaje`);
    }
    
    // Procesar archivos
    const attachments = [];
    for (const file of files) {
        try {
            const processed = await processMediaFile({
                filename: file.name || 'archivo',
                mimeType: file.type || 'application/octet-stream',
                size: file.size || 0,
                data: file
            });
            
            attachments.push({
                id: processed.id,
                filename: processed.filename,
                type: processed.type,
                size: processed.size,
                url: processed.url,
                thumbnailUrl: processed.thumbnailUrl,
                metadata: processed.metadata
            });
            
        } catch (error) {
            console.error('Error procesando archivo:', file.name, error);
            throw new Error(`Error procesando ${file.name}: ${error.message}`);
        }
    }
    
    // Determinar tipo de mensaje basado en los archivos
    const messageType = determineMessageType(attachments);
    
    // Enviar mensaje con archivos
    return await sendTextMessage(text, {
        ...options,
        type: messageType,
        attachments
    });
}

/**
 * Determina el tipo de mensaje basado en los archivos adjuntos
 * @param {Array} attachments - Archivos adjuntos
 * @returns {string} Tipo de mensaje
 */
function determineMessageType(attachments) {
    if (attachments.length === 0) return MESSAGE_TYPES.TEXT;
    
    // Si todos son del mismo tipo, usar ese tipo
    const types = [...new Set(attachments.map(att => att.type))];
    if (types.length === 1) {
        switch (types[0]) {
            case 'image': return MESSAGE_TYPES.IMAGE;
            case 'video': return MESSAGE_TYPES.VIDEO;
            case 'audio': return MESSAGE_TYPES.AUDIO;
            default: return MESSAGE_TYPES.FILE;
        }
    }
    
    // Tipos mixtos
    return MESSAGE_TYPES.FILE;
}

// =========================
// MANEJO DE COMANDOS
// =========================

/**
 * Maneja la ejecución de un comando
 * @param {string} commandText - Texto del comando
 * @param {string} chatId - ID del chat donde se ejecutó
 * @returns {Promise<Object>} Resultado del comando
 */
async function handleCommand(commandText, chatId) {
    // Añadir al historial
    addToCommandHistory(commandText);
    
    // Parsear comando
    const parsed = parseCommand(commandText);
    
    if (!parsed.isValid) {
        // Enviar mensaje de error
        return await sendSystemMessage(parsed.error, chatId);
    }
    
    // Ejecutar comando específico
    try {
        const result = await executeCommand(parsed, chatId);
        return result;
    } catch (error) {
        console.error('Error ejecutando comando:', error);
        return await sendSystemMessage(`Error ejecutando comando: ${error.message}`, chatId);
    }
}

/**
 * Ejecuta un comando parseado
 * @param {Object} parsed - Comando parseado
 * @param {string} chatId - ID del chat
 * @returns {Promise<Object>} Resultado de la ejecución
 */
async function executeCommand(parsed, chatId) {
    const { command, args } = parsed;
    
    switch (command.name) {
        case 'whisper':
            return await executeWhisperCommand(parsed);
            
        case 'help':
            return await executeHelpCommand(parsed, chatId);
            
        case 'me':
            return await executeMeCommand(parsed, chatId);
            
        case 'clear':
            return await executeClearCommand(chatId);
            
        case 'status':
            return await executeStatusCommand(parsed, chatId);
            
        case 'mute':
        case 'unmute':
            return await executeMuteCommand(parsed, chatId);
            
        case 'info':
            return await executeInfoCommand(parsed, chatId);
            
        default:
            return await sendSystemMessage(`Comando '${command.name}' no implementado`, chatId);
    }
}

/**
 * Ejecuta comando whisper
 * @param {Object} parsed - Comando parseado
 * @returns {Promise<Object>} Resultado
 */
async function executeWhisperCommand(parsed) {
    if (!parsed.isValidTarget) {
        throw new Error('Usuario no encontrado para whisper');
    }
    
    const { targetUser, message } = parsed;
    
    // Buscar o crear chat privado con el usuario
    const existingChat = findPrivateChatWithUser(targetUser.id || targetUser.username);
    
    let chatId;
    if (existingChat) {
        chatId = existingChat.id;
    } else {
        // Crear nuevo chat privado
        const newChat = createPrivateChat(targetUser);
        chatId = newChat.id;
    }
    
    // Cambiar a ese chat
    setActiveChat(chatId);
    
    // Enviar mensaje
    return await sendTextMessage(message, { 
        chatId, 
        type: MESSAGE_TYPES.TEXT 
    });
}

/**
 * Ejecuta comando help
 * @param {Object} parsed - Comando parseado
 * @param {string} chatId - ID del chat
 * @returns {Promise<Object>} Resultado
 */
async function executeHelpCommand(parsed, chatId) {
    const { specificCommand } = parsed;
    
    let helpText = '';
    
    if (specificCommand) {
        // Ayuda para comando específico
        const { getCommandHelp } = await import('./commands.js');
        const help = getCommandHelp(specificCommand);
        
        if (help) {
            helpText = `**/${help.name}** - ${help.description}\n` +
                      `Uso: ${help.usage}\n`;
            
            if (help.aliases.length > 1) {
                helpText += `Aliases: ${help.aliases.filter(a => a !== help.name).map(a => `/${a}`).join(', ')}\n`;
            }
            
            if (help.examples.length > 0) {
                helpText += `Ejemplos:\n${help.examples.map(ex => `  ${ex}`).join('\n')}`;
            }
        } else {
            helpText = `Comando '${specificCommand}' no encontrado`;
        }
    } else {
        // Ayuda general
        const { getCommandsByCategory } = await import('./commands.js');
        const categories = getCommandsByCategory();
        
        helpText = '**Comandos disponibles:**\n\n';
        
        for (const [category, commands] of Object.entries(categories)) {
            helpText += `**${category.charAt(0).toUpperCase() + category.slice(1)}:**\n`;
            for (const cmd of commands) {
                helpText += `  /${cmd.name} - ${cmd.description}\n`;
            }
            helpText += '\n';
        }
        
        helpText += 'Usa `/help <comando>` para información detallada';
    }
    
    return await sendSystemMessage(helpText, chatId);
}

/**
 * Ejecuta comando me (acción)
 * @param {Object} parsed - Comando parseado
 * @param {string} chatId - ID del chat
 * @returns {Promise<Object>} Resultado
 */
async function executeMeCommand(parsed, chatId) {
    const { actionText } = parsed;
    const currentUser = getStateSlice('user');
    
    return await sendTextMessage(`*${currentUser.displayName || currentUser.username} ${actionText}*`, {
        chatId,
        type: MESSAGE_TYPES.ACTION
    });
}

/**
 * Ejecuta comando clear
 * @param {string} chatId - ID del chat
 * @returns {Promise<Object>} Resultado
 */
async function executeClearCommand(chatId) {
    // Emitir evento para limpiar UI
    document.dispatchEvent(new CustomEvent('clearChatHistory', {
        detail: { chatId }
    }));
    
    return await sendSystemMessage('Historial de chat limpiado (solo visualmente)', chatId);
}

/**
 * Ejecuta comando status
 * @param {Object} parsed - Comando parseado
 * @param {string} chatId - ID del chat
 * @returns {Promise<Object>} Resultado
 */
async function executeStatusCommand(parsed, chatId) {
    const { status, isValidStatus } = parsed;
    
    if (!isValidStatus) {
        return await sendSystemMessage('Estados válidos: online, away, busy, offline', chatId);
    }
    
    // Actualizar estado del usuario
    updateState({
        'user.status': status,
        'user.lastSeen': new Date().toISOString()
    });
    
    // Emitir hook de cambio de estado
    const { emitUserStatusChange } = await import('./hooks.js');
    emitUserStatusChange(status);
    
    return await sendSystemMessage(`Estado cambiado a: ${status}`, chatId);
}

/**
 * Ejecuta comandos mute/unmute
 * @param {Object} parsed - Comando parseado
 * @param {string} chatId - ID del chat
 * @returns {Promise<Object>} Resultado
 */
async function executeMuteCommand(parsed, chatId) {
    const { action, target, duration } = parsed;
    
    // Importar funciones de mute
    const { muteChat, unmuteChat } = await import('./mutes.js');
    
    try {
        if (action === 'mute') {
            const muteData = muteChat(target, duration || '1hour');
            return await sendSystemMessage(`Chat/usuario '${target}' silenciado`, chatId);
        } else {
            const success = unmuteChat(target);
            if (success) {
                return await sendSystemMessage(`Silenciado removido de '${target}'`, chatId);
            } else {
                return await sendSystemMessage(`'${target}' no estaba silenciado`, chatId);
            }
        }
    } catch (error) {
        return await sendSystemMessage(`Error: ${error.message}`, chatId);
    }
}

/**
 * Ejecuta comando info
 * @param {Object} parsed - Comando parseado
 * @param {string} chatId - ID del chat
 * @returns {Promise<Object>} Resultado
 */
async function executeInfoCommand(parsed, chatId) {
    const { targetUser, isValidTarget } = parsed;
    
    if (!isValidTarget) {
        return await sendSystemMessage('Usuario no encontrado', chatId);
    }
    
    const user = targetUser;
    let infoText = `**Información de ${user.displayName || user.username}:**\n`;
    infoText += `Username: ${user.username}\n`;
    
    if (user.status) {
        infoText += `Estado: ${user.status}\n`;
    }
    
    if (user.lastSeen) {
        infoText += `Última vez visto: ${new Date(user.lastSeen).toLocaleString()}\n`;
    }
    
    if (user.bio) {
        infoText += `Bio: ${user.bio}\n`;
    }
    
    return await sendSystemMessage(infoText, chatId);
}

// =========================
// MENSAJES DEL SISTEMA
// =========================

/**
 * Envía un mensaje del sistema
 * @param {string} text - Texto del mensaje
 * @param {string} chatId - ID del chat
 * @returns {Promise<Object>} Mensaje enviado
 */
async function sendSystemMessage(text, chatId) {
    const messageData = {
        senderId: 'system',
        senderName: 'Sistema',
        text,
        type: MESSAGE_TYPES.SYSTEM,
        status: MESSAGE_STATUS.SENT,
        timestamp: new Date().toISOString()
    };
    
    return addMessage(chatId, messageData);
}

// =========================
// MANEJO DE REPLIES
// =========================

/**
 * Responde a un mensaje específico
 * @param {string} messageId - ID del mensaje a responder
 * @param {string} text - Texto de la respuesta
 * @param {Object} options - Opciones adicionales
 * @returns {Promise<Object>} Mensaje enviado
 */
export async function replyToMessage(messageId, text, options = {}) {
    const currentChat = getStateSlice('ui.activeChat') || getStateSlice('ui.activeGroup');
    if (!currentChat) {
        throw new Error('No hay chat activo');
    }
    
    // Establecer el mensaje como reply target
    setReplyingTo(messageId);
    
    // Emitir hook de reply
    emitMessageReply({
        originalMessageId: messageId,
        replyText: text,
        chatId: currentChat
    });
    
    // Enviar mensaje normal (el replyTo se toma del estado)
    return await sendTextMessage(text, options);
}

/**
 * Obtiene información de un mensaje para reply
 * @param {string} messageId - ID del mensaje
 * @param {string} chatId - ID del chat
 * @returns {Object|null} Información del mensaje
 */
export function getReplyMessageInfo(messageId, chatId) {
    const chat = getChatById(chatId) || getGroupById(chatId);
    if (!chat) return null;
    
    const message = chat.messages.find(msg => msg.id === messageId);
    if (!message) return null;
    
    return {
        id: message.id,
        senderName: message.senderName,
        text: message.text.length > 100 ? message.text.substring(0, 100) + '...' : message.text,
        type: message.type,
        timestamp: message.timestamp
    };
}

// =========================
// INDICADOR DE ESCRITURA
// =========================

/**
 * Actualiza el estado de escritura
 * @param {string} chatId - ID del chat
 * @param {boolean} isTyping - Si está escribiendo
 */
export function updateTypingState(chatId, isTyping) {
    if (!CHAT_CONFIG.enableTypingIndicator) return;
    
    const currentUser = getStateSlice('user');
    if (!currentUser) return;
    
    if (isTyping) {
        // Establecer estado de escritura
        typingStates.set(chatId, {
            userId: currentUser.id,
            username: currentUser.username,
            timestamp: Date.now()
        });
        
        // Limpiar timer anterior si existe
        if (typingTimers.has(chatId)) {
            clearTimeout(typingTimers.get(chatId));
        }
        
        // Programar limpieza automática
        const timer = setTimeout(() => {
            clearTypingState(chatId);
        }, CHAT_CONFIG.typingTimeout);
        
        typingTimers.set(chatId, timer);
        
        // Emitir hook
        emitTyping(chatId, true);
        
    } else {
        clearTypingState(chatId);
    }
    
    // Emitir evento para actualizar UI
    document.dispatchEvent(new CustomEvent('typingStateChanged', {
        detail: { chatId, isTyping, userId: currentUser.id }
    }));
}

/**
 * Limpia el estado de escritura
 * @param {string} chatId - ID del chat
 */
function clearTypingState(chatId) {
    typingStates.delete(chatId);
    
    if (typingTimers.has(chatId)) {
        clearTimeout(typingTimers.get(chatId));
        typingTimers.delete(chatId);
    }
    
    emitTyping(chatId, false);
    
    document.dispatchEvent(new CustomEvent('typingStateChanged', {
        detail: { chatId, isTyping: false }
    }));
}

/**
 * Obtiene usuarios que están escribiendo en un chat
 * @param {string} chatId - ID del chat
 * @returns {Array} Array de usuarios escribiendo
 */
export function getTypingUsers(chatId) {
    const typingState = typingStates.get(chatId);
    return typingState ? [typingState] : [];
}

// =========================
// UTILIDADES DE CHAT
// =========================

/**
 * Busca un chat privado con un usuario específico
 * @param {string} userId - ID del usuario
 * @returns {Object|null} Chat encontrado o null
 */
function findPrivateChatWithUser(userId) {
    const chats = getStateSlice('chats') || new Map();
    
    for (const [_, chat] of chats) {
        if (chat.type === 'private' && chat.participants.includes(userId)) {
            return chat;
        }
    }
    
    return null;
}

/**
 * Crea un nuevo chat privado con un usuario
 * @param {Object} user - Usuario con quien crear el chat
 * @returns {Object} Nuevo chat creado
 */
function createPrivateChat(user) {
    const currentUser = getStateSlice('user');
    const { addChat } = await import('./state.js');
    
    const chatData = {
        type: 'private',
        name: user.displayName || user.username,
        participants: [currentUser.id, user.id || user.username],
        avatar: user.avatar || '',
        createdAt: new Date().toISOString()
    };
    
    return addChat(chatData);
}

/**
 * Maneja las menciones en un mensaje
 * @param {Object} message - Mensaje con menciones
 * @param {string} chatId - ID del chat
 */
async function handleMentions(message, chatId) {
    // Notificar a usuarios mencionados via sistema de notificaciones
    await handleNewMessage({
        ...message,
        chatId,
        type: 'mention'
    });
    
    // Anunciar menciones para accesibilidad
    if (message.mentions.length > 0) {
        const count = message.mentions.length;
        announceToScreenReader(
            `${count} usuario${count > 1 ? 's' : ''} mencionado${count > 1 ? 's' : ''} en el mensaje`
        );
    }
}

/**
 * Marca un mensaje como leído
 * @param {string} messageId - ID del mensaje
 * @param {string} chatId - ID del chat
 */
export function markMessageAsRead(messageId, chatId) {
    updateMessageStatus(messageId, chatId, MESSAGE_STATUS.READ);
    emitMessageRead(messageId, chatId);
}

/**
 * Elimina un mensaje
 * @param {string} messageId - ID del mensaje
 * @param {string} chatId - ID del chat
 * @returns {boolean} Si se eliminó exitosamente
 */
export function deleteMessage(messageId, chatId) {
    if (!CHAT_CONFIG.enableMessageDeletion) {
        console.warn('Eliminación de mensajes está deshabilitada');
        return false;
    }
    
    const chat = getChatById(chatId) || getGroupById(chatId);
    if (!chat) return false;
    
    const messageIndex = chat.messages.findIndex(msg => msg.id === messageId);
    if (messageIndex === -1) return false;
    
    const message = chat.messages[messageIndex];
    const currentUser = getStateSlice('user');
    
    // Solo permitir eliminar mensajes propios
    if (message.senderId !== currentUser.id) {
        console.warn('Solo puedes eliminar tus propios mensajes');
        return false;
    }
    
    // Remover mensaje
    chat.messages.splice(messageIndex, 1);
    
    // Emitir hooks
    emitMessageDelete(messageId, chatId);
    
    // Emitir evento para UI
    document.dispatchEvent(new CustomEvent('messageDeleted', {
        detail: { messageId, chatId }
    }));
    
    console.log('🗑️ Mensaje eliminado:', messageId);
    
    return true;
}

// =========================
// CONFIGURACIÓN Y UTILIDADES
// =========================

/**
 * Configura el sistema de chat
 * @param {Object} options - Opciones de configuración
 */
export function configureChatSystem(options) {
    Object.assign(CHAT_CONFIG, options);
    console.log('🔧 Configuración de chat actualizada:', CHAT_CONFIG);
}

/**
 * Obtiene estadísticas del chat
 * @param {string} chatId - ID del chat
 * @returns {Object} Estadísticas del chat
 */
export function getChatStats(chatId) {
    const chat = getChatById(chatId) || getGroupById(chatId);
    if (!chat) return null;
    
    const stats = {
        totalMessages: chat.messages.length,
        messagesByType: {},
        messagesByUser: {},
        totalAttachments: 0,
        totalMentions: 0,
        averageMessageLength: 0
    };
    
    let totalTextLength = 0;
    
    chat.messages.forEach(msg => {
        // Por tipo
        stats.messagesByType[msg.type] = (stats.messagesByType[msg.type] || 0) + 1;
        
        // Por usuario
        stats.messagesByUser[msg.senderName] = (stats.messagesByUser[msg.senderName] || 0) + 1;
        
        // Adjuntos
        stats.totalAttachments += msg.attachments ? msg.attachments.length : 0;
        
        // Menciones
        stats.totalMentions += msg.mentions ? msg.mentions.length : 0;
        
        // Longitud de texto
        if (msg.text) {
            totalTextLength += msg.text.length;
        }
    });
    
    stats.averageMessageLength = stats.totalMessages > 0 ? 
        Math.round(totalTextLength / stats.totalMessages) : 0;
    
    return stats;
}

/**
 * Inicializa el sistema de chat
 */
export function initChatSystem() {
    console.log('💬 Inicializando sistema de chat...');
    
    // Configurar limpieza de estados de escritura al cerrar
    window.addEventListener('beforeunload', () => {
        typingTimers.forEach(timer => clearTimeout(timer));
    });
    
    // Configurar manejo de focus para auto-marcar como leído
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && CHAT_CONFIG.autoMarkAsRead) {
            const activeChat = getStateSlice('ui.activeChat') || getStateSlice('ui.activeGroup');
            if (activeChat) {
                // Auto-marcar mensajes no leídos como leídos
                const chat = getChatById(activeChat) || getGroupById(activeChat);
                if (chat) {
                    const currentUser = getStateSlice('user');
                    chat.messages.forEach(msg => {
                        if (msg.senderId !== currentUser.id && msg.status !== MESSAGE_STATUS.READ) {
                            markMessageAsRead(msg.id, activeChat);
                        }
                    });
                }
            }
        }
    });
    
    console.log('✅ Sistema de chat inicializado');
    console.log('Configuración:', CHAT_CONFIG);
}

// Debug global
if (typeof window !== 'undefined') {
    window.__CHAT_DEBUG__ = {
        sendText: sendTextMessage,
        sendMedia: sendMediaMessage,
        reply: replyToMessage,
        typing: updateTypingState,
        markRead: markMessageAsRead,
        deleteMsg: deleteMessage,
        stats: getChatStats,
        config: () => CHAT_CONFIG,
        pending: () => Array.from(messagePendingQueue.entries()),
        typingStates: () => Array.from(typingStates.entries())
    };
}

console.log('Módulo chat.js cargado correctamente');