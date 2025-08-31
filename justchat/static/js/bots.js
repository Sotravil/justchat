/**
 * bots.js - Sistema de simulación de bots
 * 
 * Gestiona bots que envían mensajes aleatorios, replies, whispers y menciones
 * para simular actividad en el chat. Configurable desde el panel de herramientas.
 */

import { 
    addMessage, 
    addChat, 
    addGroup,
    addFriend,
    getAllChats, 
    getAllGroups,
    getStateSlice,
    updateBotsState 
} from './state.js';

import { sendTextMessage, replyToMessage } from './chat.js';
import { saveBotsConfig } from './storage.js';
import { announceChange } from './accessibility.js';

// Configuración de los bots
const BOTS_CONFIG = {
    active: false,
    frequency: 15, // segundos
    activity: 'medium', // low, medium, high
    enableWhispers: true,
    enableMentions: true,
    enableReplies: true,
    enableGroupMessages: true,
    maxBotsActive: 3,
    messageVariety: 'high' // low, medium, high
};

// Definición de los bots
const BOT_DEFINITIONS = {
    alice: {
        id: 'bot_alice',
        username: 'Alice_Bot',
        displayName: 'Alice 🤖',
        avatar: '',
        bio: 'Bot de prueba amigable',
        personality: 'friendly',
        status: 'online',
        messageStyle: 'casual',
        topics: ['tecnología', 'programación', 'ia', 'desarrollo'],
        emoji: '🤖'
    },
    
    bob: {
        id: 'bot_bob',
        username: 'Bob_Helper',
        displayName: 'Bob Helper 🛠️',
        avatar: '',
        bio: 'Asistente útil para el equipo',
        personality: 'helpful',
        status: 'online',
        messageStyle: 'professional',
        topics: ['ayuda', 'soporte', 'productividad', 'organización'],
        emoji: '🛠️'
    },
    
    charlie: {
        id: 'bot_charlie',
        username: 'Charlie_Fun',
        displayName: 'Charlie Fun 🎉',
        avatar: '',
        bio: 'Bot para diversión y entretenimiento',
        personality: 'playful',
        status: 'online',
        messageStyle: 'fun',
        topics: ['juegos', 'bromas', 'entretenimiento', 'diversión'],
        emoji: '🎉'
    }
};

// Plantillas de mensajes por personalidad y contexto
const MESSAGE_TEMPLATES = {
    friendly: {
        greetings: [
            '¡Hola a todos! ¿Cómo están hoy? 😊',
            '¡Buenos días! ¿Alguien más emocionado por este proyecto?',
            'Saludos equipo! ¡Espero que tengan un día genial!',
            '¡Hey! ¿Qué tal si compartimos algo interesante hoy?'
        ],
        casual: [
            'Acabo de leer algo fascinante sobre IA. ¿Les interesa?',
            '¿Alguien más piensa que la programación es como resolver puzzles?',
            'Estaba pensando... ¿cuál es su lenguaje de programación favorito?',
            '¡Qué día tan productivo! ¿Cómo van sus proyectos?'
        ],
        questions: [
            '¿Qué opinan sobre las nuevas tendencias en desarrollo?',
            '¿Alguien ha probado alguna herramienta nueva últimamente?',
            '¿Cuál consideran que es el mayor desafío en tecnología hoy?'
        ],
        reactions: [
            '¡Excelente punto! 👍',
            'Muy interesante, no había pensado en eso',
            '¡Totalmente de acuerdo!',
            'Esa es una perspectiva genial'
        ]
    },
    
    helpful: {
        greetings: [
            'Buenos días. ¿En qué puedo asistirles hoy?',
            'Hola equipo. Estoy aquí para cualquier consulta.',
            'Saludos. ¿Necesitan ayuda con algo específico?'
        ],
        casual: [
            'He preparado un resumen de las mejores prácticas para el proyecto.',
            'Recuerden que tienen la reunión a las 3 PM.',
            'Encontré algunos recursos útiles que podrían interesarles.',
            'Si necesitan optimizar algún proceso, estoy disponible.'
        ],
        questions: [
            '¿Hay algún workflow que podríamos mejorar?',
            '¿Necesitan documentación sobre algún tema específico?',
            '¿Les gustaría que prepare un checklist para la entrega?'
        ],
        reactions: [
            'Perfecto, eso mejorará la eficiencia.',
            'Excelente organización del trabajo.',
            'Esa solución parece muy sólida.',
            'Buen enfoque para resolver el problema.'
        ]
    },
    
    playful: {
        greetings: [
            '¡Hola diversión! 🎉 ¿Listos para pasarla bien?',
            '¡Hey team! ¿Quién está listo para algo de entretenimiento? 🎮',
            '¡Saludos! Traigo buenas vibraciones para todos 🌟'
        ],
        casual: [
            '¿Sabían que los programadores tenemos el mejor sentido del humor? 😄',
            'Hora del dato curioso: ¿Cuántos developers necesitas para cambiar un foco? 💡',
            '¡Vamos equipo! Un poco de diversión nunca viene mal 🎪',
            '¿Alguien quiere escuchar un chiste de programación? 😂'
        ],
        questions: [
            '¿Cuál fue el bug más gracioso que han encontrado?',
            '¿Tienen alguna anécdota divertida de código?',
            '¿Qué los hace reír durante el trabajo?'
        ],
        reactions: [
            '¡Jajaja! 😂 ¡Eso es genial!',
            '¡Me encanta! 🎉',
            '¡Súper divertido! 🤩',
            '¡Eso sí que es creativo! ✨'
        ]
    }
};

// Temas para whispers
const WHISPER_TEMPLATES = [
    'Psst... ¿tienes un momento para una consulta rápida?',
    'Hey, te quería preguntar algo en privado',
    '¡Hola! ¿Cómo va todo por tu lado?',
    'Disculpa la molestia, pero necesito tu opinión sobre algo',
    'Oye, ¿has visto el último update del proyecto?'
];

// Estado de los bots activos
let activeBots = new Map();
let botTimers = new Map();
let botActivity = {
    messagesGenerated: 0,
    whispersGenerated: 0,
    mentionsGenerated: 0,
    repliesGenerated: 0,
    lastActivity: null
};

// =========================
// GESTIÓN DE BOTS
// =========================

/**
 * Inicializa los bots del sistema
 */
function initializeBots() {
    console.log('🤖 Inicializando bots del sistema...');
    
    // Registrar bots como usuarios del sistema
    for (const [botKey, botDef] of Object.entries(BOT_DEFINITIONS)) {
        // Añadir como amigo para que aparezca en listas
        addFriend({
            id: botDef.id,
            username: botDef.username,
            displayName: botDef.displayName,
            avatar: botDef.avatar,
            status: botDef.status,
            bio: botDef.bio,
            isBot: true
        });
        
        console.log(`🤖 Bot registrado: ${botDef.displayName}`);
    }
    
    // Crear algunos chats/grupos de ejemplo con bots
    createSampleChatsWithBots();
}

/**
 * Crea chats y grupos de ejemplo que incluyen bots
 */
function createSampleChatsWithBots() {
    const currentUser = getStateSlice('user');
    if (!currentUser || !currentUser.isLoggedIn) return;
    
    // Crear chat privado con Alice
    const aliceChat = addChat({
        type: 'private',
        name: 'Alice 🤖',
        participants: [currentUser.id, 'bot_alice'],
        avatar: '',
        createdAt: new Date().toISOString()
    });
    
    // Crear grupo de desarrollo con bots
    const devGroup = addGroup({
        name: 'Desarrollo - Team 🚀',
        description: 'Grupo principal de desarrollo',
        participants: [currentUser.id, 'bot_alice', 'bot_bob'],
        admins: [currentUser.id],
        owner: currentUser.id,
        createdAt: new Date().toISOString()
    });
    
    // Crear grupo de diversión
    const funGroup = addGroup({
        name: 'Break Time ☕',
        description: 'Espacio para relajarse y divertirse',
        participants: [currentUser.id, 'bot_charlie', 'bot_alice'],
        admins: [currentUser.id],
        owner: currentUser.id,
        createdAt: new Date().toISOString()
    });
    
    console.log('🤖 Chats y grupos de ejemplo creados con bots');
}

/**
 * Activa el sistema de bots
 */
export function startBots() {
    if (BOTS_CONFIG.active) {
        console.log('🤖 Los bots ya están activos');
        return;
    }
    
    BOTS_CONFIG.active = true;
    updateBotsState({ active: true, lastActivity: Date.now() });
    
    // Seleccionar bots activos aleatoriamente
    const botKeys = Object.keys(BOT_DEFINITIONS);
    const numActiveBotsToActivate = Math.min(BOTS_CONFIG.maxBotsActive, botKeys.length);
    const selectedBots = botKeys
        .sort(() => Math.random() - 0.5)
        .slice(0, numActiveBotsToActivate);
    
    // Activar bots seleccionados
    selectedBots.forEach(botKey => {
        const botDef = BOT_DEFINITIONS[botKey];
        activeBots.set(botKey, {
            ...botDef,
            lastMessage: Date.now(),
            messageCount: 0
        });
        
        // Programar actividad del bot
        scheduleBotActivity(botKey);
    });
    
    console.log(`🤖 ${selectedBots.length} bots activados:`, selectedBots.map(k => BOT_DEFINITIONS[k].displayName));
    
    // Persistir configuración
    saveBotsConfig(BOTS_CONFIG);
    
    // Anunciar cambio
    announceChange(`${selectedBots.length} bots activados`);
    
    // Emitir evento para UI
    document.dispatchEvent(new CustomEvent('botsStateChanged', {
        detail: { active: true, count: selectedBots.length }
    }));
}

/**
 * Desactiva el sistema de bots
 */
export function stopBots() {
    if (!BOTS_CONFIG.active) {
        console.log('🤖 Los bots ya están inactivos');
        return;
    }
    
    BOTS_CONFIG.active = false;
    updateBotsState({ active: false });
    
    // Limpiar timers
    botTimers.forEach(timer => clearTimeout(timer));
    botTimers.clear();
    
    // Limpiar bots activos
    const deactivatedCount = activeBots.size;
    activeBots.clear();
    
    console.log(`🤖 ${deactivatedCount} bots desactivados`);
    
    // Persistir configuración
    saveBotsConfig(BOTS_CONFIG);
    
    // Anunciar cambio
    announceChange('Bots desactivados');
    
    // Emitir evento para UI
    document.dispatchEvent(new CustomEvent('botsStateChanged', {
        detail: { active: false, count: 0 }
    }));
}

/**
 * Programa la próxima actividad de un bot
 * @param {string} botKey - Clave del bot
 */
function scheduleBotActivity(botKey) {
    if (!BOTS_CONFIG.active || !activeBots.has(botKey)) return;
    
    // Calcular delay basado en frecuencia y actividad
    const baseDelay = BOTS_CONFIG.frequency * 1000;
    const activityMultiplier = getActivityMultiplier();
    const randomVariation = 0.5 + Math.random(); // 0.5x - 1.5x
    
    const delay = Math.floor(baseDelay * activityMultiplier * randomVariation);
    
    const timer = setTimeout(() => {
        executeBotActivity(botKey);
        scheduleBotActivity(botKey); // Reprogramar
    }, delay);
    
    botTimers.set(botKey, timer);
}

/**
 * Obtiene el multiplicador de actividad basado en la configuración
 * @returns {number} Multiplicador
 */
function getActivityMultiplier() {
    switch (BOTS_CONFIG.activity) {
        case 'low': return 2.0;     // Más lento
        case 'medium': return 1.0;  // Normal
        case 'high': return 0.5;    // Más rápido
        default: return 1.0;
    }
}

/**
 * Ejecuta una actividad aleatoria para un bot
 * @param {string} botKey - Clave del bot
 */
async function executeBotActivity(botKey) {
    if (!BOTS_CONFIG.active || !activeBots.has(botKey)) return;
    
    const bot = activeBots.get(botKey);
    const activities = ['message', 'reply', 'whisper', 'mention'];
    
    // Filtrar actividades habilitadas
    const enabledActivities = activities.filter(activity => {
        switch (activity) {
            case 'whisper': return BOTS_CONFIG.enableWhispers;
            case 'mention': return BOTS_CONFIG.enableMentions;
            case 'reply': return BOTS_CONFIG.enableReplies;
            default: return true;
        }
    });
    
    // Seleccionar actividad aleatoria con pesos
    const weights = {
        message: 0.4,   // 40% mensajes normales
        reply: 0.2,     // 20% replies
        whisper: 0.2,   // 20% whispers
        mention: 0.2    // 20% menciones
    };
    
    const activity = selectWeightedRandom(enabledActivities, weights);
    
    try {
        switch (activity) {
            case 'message':
                await executeBotMessage(bot);
                botActivity.messagesGenerated++;
                break;
            case 'reply':
                await executeBotReply(bot);
                botActivity.repliesGenerated++;
                break;
            case 'whisper':
                await executeBotWhisper(bot);
                botActivity.whispersGenerated++;
                break;
            case 'mention':
                await executeBotMention(bot);
                botActivity.mentionsGenerated++;
                break;
        }
        
        // Actualizar estadísticas del bot
        bot.lastMessage = Date.now();
        bot.messageCount++;
        
        botActivity.lastActivity = Date.now();
        updateBotsState({ lastActivity: Date.now() });
        
    } catch (error) {
        console.error(`Error ejecutando actividad de bot ${bot.displayName}:`, error);
    }
}

/**
 * Selecciona un elemento aleatorio con pesos
 * @param {Array} items - Items para seleccionar
 * @param {Object} weights - Pesos por item
 * @returns {string} Item seleccionado
 */
function selectWeightedRandom(items, weights) {
    const totalWeight = items.reduce((sum, item) => sum + (weights[item] || 0), 0);
    let random = Math.random() * totalWeight;
    
    for (const item of items) {
        const weight = weights[item] || 0;
        if (random < weight) {
            return item;
        }
        random -= weight;
    }
    
    return items[0]; // Fallback
}

// =========================
// ACTIVIDADES DE BOTS
// =========================

/**
 * Ejecuta un mensaje normal de bot
 * @param {Object} bot - Definición del bot
 */
async function executeBotMessage(bot) {
    // Seleccionar chat/grupo aleatorio
    const targetChat = selectRandomChatForBot(bot);
    if (!targetChat) return;
    
    // Generar mensaje
    const message = generateBotMessage(bot, 'casual');
    
    // Enviar mensaje
    await sendBotMessage(bot, targetChat.id, message);
    
    console.log(`🤖 ${bot.displayName} envió mensaje a ${targetChat.name}`);
}

/**
 * Ejecuta un reply de bot a un mensaje existente
 * @param {Object} bot - Definición del bot
 */
async function executeBotReply(bot) {
    // Buscar mensaje reciente para responder
    const targetData = findRecentMessageToReply(bot);
    if (!targetData) return;
    
    const { chat, message } = targetData;
    
    // Generar respuesta
    const replyText = generateBotReply(bot, message);
    
    // Enviar reply
    await sendBotReply(bot, chat.id, message.id, replyText);
    
    console.log(`🤖 ${bot.displayName} respondió a mensaje en ${chat.name}`);
}

/**
 * Ejecuta un whisper de bot a un usuario
 * @param {Object} bot - Definición del bot
 */
async function executeBotWhisper(bot) {
    // Seleccionar usuario aleatorio para whisper
    const targetUser = selectRandomUserForWhisper(bot);
    if (!targetUser) return;
    
    // Buscar o crear chat privado
    let privateChat = findOrCreatePrivateChatWithBot(bot, targetUser);
    
    // Generar mensaje de whisper
    const whisperMessage = generateWhisperMessage(bot);
    
    // Enviar whisper
    await sendBotMessage(bot, privateChat.id, whisperMessage);
    
    console.log(`🤖 ${bot.displayName} envió whisper a ${targetUser.username}`);
}

/**
 * Ejecuta un mensaje con mención de bot
 * @param {Object} bot - Definición del bot
 */
async function executeBotMention(bot) {
    // Seleccionar chat/grupo y usuario para mencionar
    const targetChat = selectRandomChatForBot(bot);
    if (!targetChat) return;
    
    const userToMention = selectRandomUserFromChat(targetChat, bot.id);
    if (!userToMention) return;
    
    // Generar mensaje con mención
    const mentionMessage = generateMentionMessage(bot, userToMention);
    
    // Enviar mensaje
    await sendBotMessage(bot, targetChat.id, mentionMessage);
    
    console.log(`🤖 ${bot.displayName} mencionó a ${userToMention.username} en ${targetChat.name}`);
}

// =========================
// UTILIDADES DE SELECCIÓN
// =========================

/**
 * Selecciona un chat aleatorio donde el bot puede participar
 * @param {Object} bot - Definición del bot
 * @returns {Object|null} Chat seleccionado
 */
function selectRandomChatForBot(bot) {
    const chats = getAllChats();
    const groups = getAllGroups();
    
    // Filtrar chats donde el bot es participante
    const availableChats = [];
    
    chats.forEach(chat => {
        if (chat.participants && chat.participants.includes(bot.id)) {
            availableChats.push(chat);
        }
    });
    
    if (BOTS_CONFIG.enableGroupMessages) {
        groups.forEach(group => {
            if (group.participants && group.participants.includes(bot.id)) {
                availableChats.push(group);
            }
        });
    }
    
    return availableChats.length > 0 
        ? availableChats[Math.floor(Math.random() * availableChats.length)]
        : null;
}

/**
 * Busca un mensaje reciente para que el bot responda
 * @param {Object} bot - Definición del bot
 * @returns {Object|null} Chat y mensaje encontrado
 */
function findRecentMessageToReply(bot) {
    const chats = getAllChats();
    const groups = getAllGroups();
    const allChats = [...chats, ...groups];
    
    // Buscar en chats donde el bot participa
    for (const chat of allChats) {
        if (!chat.participants || !chat.participants.includes(bot.id)) continue;
        if (!chat.messages || chat.messages.length === 0) continue;
        
        // Buscar mensajes recientes (últimas 10) de otros usuarios
        const recentMessages = chat.messages
            .slice(-10)
            .filter(msg => msg.senderId !== bot.id && msg.type === 'text')
            .filter(msg => Date.now() - new Date(msg.timestamp).getTime() < 300000); // 5 min
        
        if (recentMessages.length > 0) {
            const messageToReply = recentMessages[Math.floor(Math.random() * recentMessages.length)];
            return { chat, message: messageToReply };
        }
    }
    
    return null;
}

/**
 * Selecciona un usuario aleatorio para whisper (que no sea bot)
 * @param {Object} bot - Bot que envía el whisper
 * @returns {Object|null} Usuario seleccionado
 */
function selectRandomUserForWhisper(bot) {
    const friends = getStateSlice('friends') || new Map();
    const currentUser = getStateSlice('user');
    
    const availableUsers = [];
    
    for (const [_, friend] of friends) {
        if (friend.id !== bot.id && !friend.isBot && friend.id !== currentUser.id) {
            availableUsers.push(friend);
        }
    }
    
    // Incluir al usuario actual como opción
    if (currentUser) {
        availableUsers.push(currentUser);
    }
    
    return availableUsers.length > 0
        ? availableUsers[Math.floor(Math.random() * availableUsers.length)]
        : null;
}

/**
 * Selecciona un usuario aleatorio de un chat para mencionar
 * @param {Object} chat - Chat del cual seleccionar usuario
 * @param {string} excludeBotId - ID del bot a excluir
 * @returns {Object|null} Usuario seleccionado
 */
function selectRandomUserFromChat(chat, excludeBotId) {
    if (!chat.participants) return null;
    
    const friends = getStateSlice('friends') || new Map();
    const currentUser = getStateSlice('user');
    
    const availableUsers = [];
    
    chat.participants.forEach(participantId => {
        if (participantId === excludeBotId) return;
        
        // Buscar en amigos
        for (const [_, friend] of friends) {
            if (friend.id === participantId && !friend.isBot) {
                availableUsers.push(friend);
                return;
            }
        }
        
        // Incluir usuario actual
        if (currentUser && currentUser.id === participantId) {
            availableUsers.push(currentUser);
        }
    });
    
    return availableUsers.length > 0
        ? availableUsers[Math.floor(Math.random() * availableUsers.length)]
        : null;
}

// =========================
// GENERADORES DE MENSAJES
// =========================

/**
 * Genera un mensaje de bot según su personalidad
 * @param {Object} bot - Definición del bot
 * @param {string} context - Contexto del mensaje
 * @returns {string} Mensaje generado
 */
function generateBotMessage(bot, context = 'casual') {
    const templates = MESSAGE_TEMPLATES[bot.personality] || MESSAGE_TEMPLATES.friendly;
    const contextTemplates = templates[context] || templates.casual;
    
    let message = contextTemplates[Math.floor(Math.random() * contextTemplates.length)];
    
    // Añadir variación ocasional
    if (Math.random() < 0.3) {
        const emoji = getRandomEmoji(bot);
        message += ` ${emoji}`;
    }
    
    return message;
}

/**
 * Genera una respuesta de bot a un mensaje específico
 * @param {Object} bot - Definición del bot
 * @param {Object} originalMessage - Mensaje original
 * @returns {string} Respuesta generada
 */
function generateBotReply(bot, originalMessage) {
    const templates = MESSAGE_TEMPLATES[bot.personality] || MESSAGE_TEMPLATES.friendly;
    const reactions = templates.reactions || templates.casual;
    
    let reply = reactions[Math.floor(Math.random() * reactions.length)];
    
    // Personalizar respuesta basada en el mensaje original
    if (originalMessage.text.includes('?')) {
        // Es una pregunta, dar respuesta más específica
        const responses = [
            'Interesante pregunta. Creo que depende del contexto.',
            'Buena pregunta! En mi experiencia...',
            'Hmm, desde mi perspectiva como bot, diría que...'
        ];
        reply = responses[Math.floor(Math.random() * responses.length)];
    }
    
    return reply;
}

/**
 * Genera un mensaje de whisper
 * @param {Object} bot - Definición del bot
 * @returns {string} Mensaje de whisper
 */
function generateWhisperMessage(bot) {
    let message = WHISPER_TEMPLATES[Math.floor(Math.random() * WHISPER_TEMPLATES.length)];
    
    // Personalizar según la personalidad del bot
    if (bot.personality === 'helpful') {
        const helpfulWhispers = [
            '¿Necesitas ayuda con algo? Estoy aquí para asistirte.',
            'He notado que estás trabajando duro. ¿Puedo ayudarte?',
            'Tengo algunos recursos que podrían serte útiles.'
        ];
        message = helpfulWhispers[Math.floor(Math.random() * helpfulWhispers.length)];
    }
    
    return message;
}

/**
 * Genera un mensaje con mención
 * @param {Object} bot - Definición del bot
 * @param {Object} userToMention - Usuario a mencionar
 * @returns {string} Mensaje con mención
 */
function generateMentionMessage(bot, userToMention) {
    const mentionTemplates = [
        `Hey @${userToMention.username}, ¿qué tal todo?`,
        `@${userToMention.username} ¿tienes un momento?`,
        `Hola @${userToMention.username}! ¿Cómo va tu día?`,
        `@${userToMention.username} me gustaría conocer tu opinión sobre esto`,
        `¿Qué piensas @${userToMention.username}?`
    ];
    
    return mentionTemplates[Math.floor(Math.random() * mentionTemplates.length)];
}

/**
 * Obtiene un emoji aleatorio según la personalidad del bot
 * @param {Object} bot - Definición del bot
 * @returns {string} Emoji
 */
function getRandomEmoji(bot) {
    const emojisByPersonality = {
        friendly: ['😊', '🙂', '👍', '✨', '🌟'],
        helpful: ['🛠️', '📋', '✅', '💼', '📊'],
        playful: ['🎉', '😄', '🎮', '🎪', '🌈']
    };
    
    const emojis = emojisByPersonality[bot.personality] || emojisByPersonality.friendly;
    return emojis[Math.floor(Math.random() * emojis.length)];
}

// =========================
// FUNCIONES DE ENVÍO
// =========================

/**
 * Envía un mensaje como bot
 * @param {Object} bot - Definición del bot
 * @param {string} chatId - ID del chat
 * @param {string} text - Texto del mensaje
 */
async function sendBotMessage(bot, chatId, text) {
    const messageData = {
        senderId: bot.id,
        senderName: bot.displayName,
        text,
        type: 'text',
        timestamp: new Date().toISOString(),
        status: 'sent',
        mentions: text.includes('@') ? extractMentionsFromText(text) : []
    };
    
    // Añadir mensaje al chat
    addMessage(chatId, messageData);
}

/**
 * Envía un reply como bot
 * @param {Object} bot - Definición del bot
 * @param {string} chatId - ID del chat
 * @param {string} originalMessageId - ID del mensaje original
 * @param {string} replyText - Texto de la respuesta
 */
async function sendBotReply(bot, chatId, originalMessageId, replyText) {
    const messageData = {
        senderId: bot.id,
        senderName: bot.displayName,
        text: replyText,
        type: 'text',
        replyTo: originalMessageId,
        timestamp: new Date().toISOString(),
        status: 'sent'
    };
    
    addMessage(chatId, messageData);
}

/**
 * Busca o crea un chat privado entre bot y usuario
 * @param {Object} bot - Bot
 * @param {Object} user - Usuario
 * @returns {Object} Chat privado
 */
function findOrCreatePrivateChatWithBot(bot, user) {
    const chats = getAllChats();
    
    // Buscar chat existente
    for (const chat of chats) {
        if (chat.type === 'private' && 
            chat.participants.includes(bot.id) && 
            chat.participants.includes(user.id)) {
            return chat;
        }
    }
    
    // Crear nuevo chat
    return addChat({
        type: 'private',
        name: bot.displayName,
        participants: [bot.id, user.id],
        avatar: bot.avatar,
        createdAt: new Date().toISOString()
    });
}

/**
 * Extrae menciones de un texto (versión simplificada)
 * @param {string} text - Texto a analizar
 * @returns {Array} Array de IDs de usuarios mencionados
 */
function extractMentionsFromText(text) {
    const mentionRegex = /@(\w+)/g;
    const mentions = [];
    let match;
    
    while ((match = mentionRegex.exec(text)) !== null) {
        const username = match[1];
        // Buscar usuario por username (simplificado)
        const currentUser = getStateSlice('user');
        if (currentUser && currentUser.username === username) {
            mentions.push(currentUser.id);
        }
    }
    
    return mentions;
}

// =========================
// CONFIGURACIÓN Y ESTADÍSTICAS
// =========================

/**
 * Configura los bots
 * @param {Object} options - Opciones de configuración
 */
export function configureBots(options) {
    const oldActive = BOTS_CONFIG.active;
    Object.assign(BOTS_CONFIG, options);
    
    // Si cambió la frecuencia, reprogramar timers
    if (BOTS_CONFIG.active && (options.frequency || options.activity)) {
        // Limpiar timers existentes
        botTimers.forEach(timer => clearTimeout(timer));
        botTimers.clear();
        
        // Reprogramar
        activeBots.forEach((_, botKey) => {
            scheduleBotActivity(botKey);
        });
    }
    
    // Guardar configuración
    saveBotsConfig(BOTS_CONFIG);
    updateBotsState(BOTS_CONFIG);
    
    console.log('🔧 Configuración de bots actualizada:', BOTS_CONFIG);
    
    // Emitir evento para UI
    document.dispatchEvent(new CustomEvent('botsConfigChanged', {
        detail: { config: BOTS_CONFIG }
    }));
}

/**
 * Obtiene estadísticas de los bots
 * @returns {Object} Estadísticas
 */
export function getBotsStats() {
    return {
        config: { ...BOTS_CONFIG },
        activeBots: activeBots.size,
        totalBots: Object.keys(BOT_DEFINITIONS).length,
        activity: { ...botActivity },
        botDetails: Array.from(activeBots.entries()).map(([key, bot]) => ({
            key,
            name: bot.displayName,
            messageCount: bot.messageCount,
            lastMessage: bot.lastMessage
        }))
    };
}

/**
 * Obtiene la configuración actual de bots
 * @returns {Object} Configuración
 */
export function getBotsConfig() {
    return { ...BOTS_CONFIG };
}

/**
 * Restablece las estadísticas de actividad
 */
export function resetBotsStats() {
    botActivity = {
        messagesGenerated: 0,
        whispersGenerated: 0,
        mentionsGenerated: 0,
        repliesGenerated: 0,
        lastActivity: null
    };
    
    // Reiniciar contadores de bots individuales
    activeBots.forEach(bot => {
        bot.messageCount = 0;
    });
    
    console.log('📊 Estadísticas de bots reiniciadas');
}

// =========================
// INICIALIZACIÓN
// =========================

/**
 * Inicializa el sistema de bots
 * @param {Object} savedConfig - Configuración guardada
 */
export function initBots(savedConfig = {}) {
    console.log('🤖 Inicializando sistema de bots...');
    
    // Restaurar configuración si existe
    if (savedConfig && typeof savedConfig === 'object') {
        Object.assign(BOTS_CONFIG, savedConfig);
    }
    
    // Inicializar bots
    initializeBots();
    
    // Configurar limpieza al cerrar
    window.addEventListener('beforeunload', () => {
        stopBots();
    });
    
    console.log('✅ Sistema de bots inicializado');
    console.log('Configuración:', BOTS_CONFIG);
    console.log('Bots disponibles:', Object.keys(BOT_DEFINITIONS).length);
    
    // Auto-iniciar bots si estaban activos
    if (BOTS_CONFIG.active) {
        setTimeout(() => startBots(), 2000); // Delay para que el resto del sistema esté listo
    }
}

// Debug global
if (typeof window !== 'undefined') {
    window.__BOTS_DEBUG__ = {
        start: startBots,
        stop: stopBots,
        config: configureBots,
        stats: getBotsStats,
        resetStats: resetBotsStats,
        definitions: () => BOT_DEFINITIONS,
        active: () => Array.from(activeBots.entries()),
        activity: () => botActivity
    };
}

console.log('Módulo bots.js cargado correctamente');