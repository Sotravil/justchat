/**
 * commands.js - Sistema de parsing de comandos y menciones
 * 
 * Parsea comandos como /w username, /whisper username, menciones @usuario
 * y otros comandos especiales del chat. Incluye validación, autocompletado
 * y historial de comandos.
 */

import { getStateSlice, getAllChats, getAllGroups, getChatById, getGroupById } from './state.js';
import { saveCommandHistory } from './storage.js';

// Configuración del sistema de comandos
const COMMAND_CONFIG = {
    commandPrefix: '/',
    mentionPrefix: '@',
    maxHistorySize: 100,
    enableAutoComplete: true,
    caseSensitive: false,
    allowPartialMatches: true,
    validateUsers: true
};

// Definición de comandos disponibles
const AVAILABLE_COMMANDS = {
    // Comandos de whisper/mensaje privado
    w: {
        name: 'whisper',
        aliases: ['w', 'whisper', 'pm', 'msg'],
        description: 'Envía un mensaje privado a un usuario',
        usage: '/w <usuario> <mensaje>',
        minArgs: 2,
        category: 'messaging',
        requiresTarget: true,
        targetType: 'user'
    },
    
    whisper: {
        name: 'whisper',
        aliases: ['w', 'whisper', 'pm', 'msg'],
        description: 'Envía un mensaje privado a un usuario',
        usage: '/whisper <usuario> <mensaje>',
        minArgs: 2,
        category: 'messaging',
        requiresTarget: true,
        targetType: 'user'
    },
    
    // Comandos de información
    help: {
        name: 'help',
        aliases: ['help', 'h', '?'],
        description: 'Muestra la lista de comandos disponibles',
        usage: '/help [comando]',
        minArgs: 0,
        category: 'info',
        requiresTarget: false
    },
    
    me: {
        name: 'me',
        aliases: ['me', 'action'],
        description: 'Envía un mensaje de acción',
        usage: '/me <acción>',
        minArgs: 1,
        category: 'messaging',
        requiresTarget: false
    },
    
    // Comandos de chat
    clear: {
        name: 'clear',
        aliases: ['clear', 'cls'],
        description: 'Limpia el historial de chat visible',
        usage: '/clear',
        minArgs: 0,
        category: 'chat',
        requiresTarget: false
    },
    
    mute: {
        name: 'mute',
        aliases: ['mute', 'silence'],
        description: 'Silencia un chat o usuario',
        usage: '/mute <usuario/chat> [duración]',
        minArgs: 1,
        category: 'moderation',
        requiresTarget: true,
        targetType: 'any'
    },
    
    unmute: {
        name: 'unmute',
        aliases: ['unmute', 'unsilence'],
        description: 'Quita el silenciado de un chat o usuario',
        usage: '/unmute <usuario/chat>',
        minArgs: 1,
        category: 'moderation',
        requiresTarget: true,
        targetType: 'any'
    },
    
    // Comandos de estado
    status: {
        name: 'status',
        aliases: ['status', 'away', 'busy', 'online'],
        description: 'Cambia tu estado de conexión',
        usage: '/status <online|away|busy|offline>',
        minArgs: 1,
        category: 'user',
        requiresTarget: false
    },
    
    // Comandos de información
    info: {
        name: 'info',
        aliases: ['info', 'whois'],
        description: 'Muestra información sobre un usuario',
        usage: '/info <usuario>',
        minArgs: 1,
        category: 'info',
        requiresTarget: true,
        targetType: 'user'
    }
};

// Historial de comandos ejecutados
let commandHistory = [];

// Cache de usuarios para autocompletado
let userCache = new Map();

// =========================
// FUNCIONES DE PARSING
// =========================

/**
 * Determina si un texto contiene un comando
 * @param {string} text - Texto a analizar
 * @returns {boolean} True si es un comando
 */
export function isCommand(text) {
    if (!text || typeof text !== 'string') return false;
    return text.trim().startsWith(COMMAND_CONFIG.commandPrefix);
}

/**
 * Determina si un texto contiene menciones
 * @param {string} text - Texto a analizar
 * @returns {boolean} True si contiene menciones
 */
export function hasMentions(text) {
    if (!text || typeof text !== 'string') return false;
    const mentionRegex = new RegExp(`\\${COMMAND_CONFIG.mentionPrefix}\\w+`, 'g');
    return mentionRegex.test(text);
}

/**
 * Parsea un comando completo
 * @param {string} text - Texto del comando
 * @returns {Object} Información del comando parseado
 */
export function parseCommand(text) {
    if (!isCommand(text)) {
        return {
            isValid: false,
            error: 'No es un comando válido',
            originalText: text
        };
    }
    
    // Limpiar texto y dividir en partes
    const cleanText = text.trim().substring(1); // Remover prefix
    const parts = cleanText.split(/\s+/);
    const commandName = parts[0].toLowerCase();
    const args = parts.slice(1);
    
    // Buscar comando
    const command = findCommand(commandName);
    if (!command) {
        return {
            isValid: false,
            error: `Comando '${commandName}' no reconocido. Usa /help para ver comandos disponibles.`,
            originalText: text,
            commandName
        };
    }
    
    // Validar argumentos
    const validation = validateCommandArgs(command, args);
    if (!validation.isValid) {
        return {
            isValid: false,
            error: validation.error,
            originalText: text,
            command,
            commandName,
            args
        };
    }
    
    // Parsear según tipo de comando
    const parsed = parseSpecificCommand(command, args);
    
    return {
        isValid: true,
        command,
        commandName,
        args,
        originalText: text,
        ...parsed
    };
}

/**
 * Busca un comando por nombre o alias
 * @param {string} name - Nombre del comando
 * @returns {Object|null} Comando encontrado o null
 */
function findCommand(name) {
    const searchName = COMMAND_CONFIG.caseSensitive ? name : name.toLowerCase();
    
    // Búsqueda exacta por nombre principal
    for (const [key, command] of Object.entries(AVAILABLE_COMMANDS)) {
        const commandName = COMMAND_CONFIG.caseSensitive ? key : key.toLowerCase();
        if (commandName === searchName) {
            return { ...command, key };
        }
    }
    
    // Búsqueda por aliases
    for (const [key, command] of Object.entries(AVAILABLE_COMMANDS)) {
        const aliases = command.aliases.map(alias => 
            COMMAND_CONFIG.caseSensitive ? alias : alias.toLowerCase()
        );
        
        if (aliases.includes(searchName)) {
            return { ...command, key };
        }
    }
    
    return null;
}

/**
 * Valida los argumentos de un comando
 * @param {Object} command - Definición del comando
 * @param {Array} args - Argumentos proporcionados
 * @returns {Object} Resultado de la validación
 */
function validateCommandArgs(command, args) {
    // Verificar número mínimo de argumentos
    if (args.length < command.minArgs) {
        return {
            isValid: false,
            error: `El comando '${command.name}' requiere al menos ${command.minArgs} argumento(s). Uso: ${command.usage}`
        };
    }
    
    // Validar objetivo si es requerido
    if (command.requiresTarget && args.length > 0) {
        const targetValidation = validateCommandTarget(command.targetType, args[0]);
        if (!targetValidation.isValid) {
            return targetValidation;
        }
    }
    
    return { isValid: true };
}

/**
 * Valida el objetivo de un comando (usuario, chat, etc.)
 * @param {string} targetType - Tipo de objetivo esperado
 * @param {string} target - Objetivo proporcionado
 * @returns {Object} Resultado de la validación
 */
function validateCommandTarget(targetType, target) {
    if (!COMMAND_CONFIG.validateUsers) {
        return { isValid: true };
    }
    
    switch (targetType) {
        case 'user':
            return validateUser(target);
        case 'chat':
            return validateChat(target);
        case 'any':
            // Intentar validar como usuario primero, luego como chat
            const userValidation = validateUser(target);
            if (userValidation.isValid) return userValidation;
            
            const chatValidation = validateChat(target);
            if (chatValidation.isValid) return chatValidation;
            
            return {
                isValid: false,
                error: `'${target}' no es un usuario o chat válido`
            };
        default:
            return { isValid: true };
    }
}

/**
 * Valida si un usuario existe
 * @param {string} username - Nombre de usuario
 * @returns {Object} Resultado de la validación
 */
function validateUser(username) {
    // Limpiar @ si está presente
    const cleanUsername = username.startsWith('@') ? username.substring(1) : username;
    
    // Buscar en amigos
    const friends = getStateSlice('friends') || new Map();
    for (const [_, friend] of friends) {
        if (friend.username.toLowerCase() === cleanUsername.toLowerCase()) {
            return {
                isValid: true,
                user: friend,
                type: 'user'
            };
        }
    }
    
    // Buscar en usuarios conocidos
    const users = getStateSlice('users') || new Map();
    for (const [_, user] of users) {
        if (user.username && user.username.toLowerCase() === cleanUsername.toLowerCase()) {
            return {
                isValid: true,
                user: user,
                type: 'user'
            };
        }
    }
    
    // Si no encontramos el usuario pero no es requerido validarlo estrictamente
    if (!COMMAND_CONFIG.validateUsers) {
        return {
            isValid: true,
            user: { username: cleanUsername },
            type: 'user'
        };
    }
    
    return {
        isValid: false,
        error: `Usuario '${cleanUsername}' no encontrado`
    };
}

/**
 * Valida si un chat existe
 * @param {string} chatId - ID o nombre del chat
 * @returns {Object} Resultado de la validación
 */
function validateChat(chatId) {
    // Buscar por ID exacto
    const chat = getChatById(chatId);
    if (chat) {
        return {
            isValid: true,
            chat: chat,
            type: 'chat'
        };
    }
    
    const group = getGroupById(chatId);
    if (group) {
        return {
            isValid: true,
            chat: group,
            type: 'group'
        };
    }
    
    // Buscar por nombre
    const allChats = getAllChats();
    for (const chat of allChats) {
        if (chat.name && chat.name.toLowerCase() === chatId.toLowerCase()) {
            return {
                isValid: true,
                chat: chat,
                type: 'chat'
            };
        }
    }
    
    const allGroups = getAllGroups();
    for (const group of allGroups) {
        if (group.name && group.name.toLowerCase() === chatId.toLowerCase()) {
            return {
                isValid: true,
                chat: group,
                type: 'group'
            };
        }
    }
    
    return {
        isValid: false,
        error: `Chat '${chatId}' no encontrado`
    };
}

/**
 * Parsea comandos específicos con lógica especializada
 * @param {Object} command - Definición del comando
 * @param {Array} args - Argumentos del comando
 * @returns {Object} Información específica del comando
 */
function parseSpecificCommand(command, args) {
    switch (command.name) {
        case 'whisper':
            return parseWhisperCommand(args);
        case 'help':
            return parseHelpCommand(args);
        case 'me':
            return parseMeCommand(args);
        case 'status':
            return parseStatusCommand(args);
        case 'mute':
        case 'unmute':
            return parseMuteCommand(command.name, args);
        case 'info':
            return parseInfoCommand(args);
        default:
            return {
                action: command.name,
                params: args
            };
    }
}

/**
 * Parsea comando whisper específicamente
 * @param {Array} args - Argumentos del comando
 * @returns {Object} Información del whisper
 */
function parseWhisperCommand(args) {
    const targetUser = args[0];
    const message = args.slice(1).join(' ');
    
    const userValidation = validateUser(targetUser);
    
    return {
        action: 'whisper',
        targetUser: userValidation.isValid ? userValidation.user : { username: targetUser },
        message: message,
        isValidTarget: userValidation.isValid
    };
}

/**
 * Parsea comando help
 * @param {Array} args - Argumentos del comando
 * @returns {Object} Información de ayuda
 */
function parseHelpCommand(args) {
    const specificCommand = args.length > 0 ? args[0] : null;
    
    return {
        action: 'help',
        specificCommand: specificCommand,
        showAll: !specificCommand
    };
}

/**
 * Parsea comando me (acción)
 * @param {Array} args - Argumentos del comando
 * @returns {Object} Información de la acción
 */
function parseMeCommand(args) {
    return {
        action: 'me',
        actionText: args.join(' ')
    };
}

/**
 * Parsea comando status
 * @param {Array} args - Argumentos del comando
 * @returns {Object} Información del estado
 */
function parseStatusCommand(args) {
    const validStatuses = ['online', 'away', 'busy', 'offline'];
    const newStatus = args[0].toLowerCase();
    
    return {
        action: 'status',
        status: newStatus,
        isValidStatus: validStatuses.includes(newStatus)
    };
}

/**
 * Parsea comandos mute/unmute
 * @param {string} action - 'mute' o 'unmute'
 * @param {Array} args - Argumentos del comando
 * @returns {Object} Información del mute
 */
function parseMuteCommand(action, args) {
    const target = args[0];
    const duration = action === 'mute' && args.length > 1 ? args[1] : null;
    
    return {
        action: action,
        target: target,
        duration: duration
    };
}

/**
 * Parsea comando info
 * @param {Array} args - Argumentos del comando
 * @returns {Object} Información del usuario consultado
 */
function parseInfoCommand(args) {
    const targetUser = args[0];
    const userValidation = validateUser(targetUser);
    
    return {
        action: 'info',
        targetUser: userValidation.isValid ? userValidation.user : { username: targetUser },
        isValidTarget: userValidation.isValid
    };
}

// =========================
// FUNCIONES DE MENCIONES
// =========================

/**
 * Extrae todas las menciones de un texto
 * @param {string} text - Texto a analizar
 * @returns {Array} Array de menciones encontradas
 */
export function extractMentions(text) {
    if (!text || typeof text !== 'string') return [];
    
    const mentionRegex = new RegExp(`\\${COMMAND_CONFIG.mentionPrefix}(\\w+)`, 'g');
    const mentions = [];
    let match;
    
    while ((match = mentionRegex.exec(text)) !== null) {
        const username = match[1];
        const userValidation = validateUser(username);
        
        mentions.push({
            username: username,
            fullMatch: match[0],
            startIndex: match.index,
            endIndex: match.index + match[0].length,
            isValid: userValidation.isValid,
            user: userValidation.isValid ? userValidation.user : null
        });
    }
    
    return mentions;
}

/**
 * Reemplaza menciones en texto con HTML formateado
 * @param {string} text - Texto original
 * @returns {string} Texto con menciones formateadas
 */
export function formatMentions(text) {
    if (!hasMentions(text)) return text;
    
    const mentions = extractMentions(text);
    let formattedText = text;
    
    // Procesar menciones de atrás hacia adelante para no alterar los índices
    mentions.reverse().forEach(mention => {
        const replacement = `<span class="mention ${mention.isValid ? 'valid' : 'invalid'}" data-username="${mention.username}">${mention.fullMatch}</span>`;
        
        formattedText = formattedText.substring(0, mention.startIndex) + 
                      replacement + 
                      formattedText.substring(mention.endIndex);
    });
    
    return formattedText;
}

/**
 * Obtiene los IDs de usuarios mencionados válidos
 * @param {string} text - Texto a analizar
 * @returns {Array} Array de IDs de usuarios mencionados
 */
export function getMentionedUserIds(text) {
    const mentions = extractMentions(text);
    return mentions
        .filter(mention => mention.isValid && mention.user)
        .map(mention => mention.user.id);
}

// =========================
// AUTOCOMPLETADO
// =========================

/**
 * Actualiza el cache de usuarios para autocompletado
 */
function updateUserCache() {
    userCache.clear();
    
    // Añadir amigos
    const friends = getStateSlice('friends') || new Map();
    for (const [_, friend] of friends) {
        if (friend.username) {
            userCache.set(friend.username.toLowerCase(), friend);
        }
    }
    
    // Añadir usuarios conocidos
    const users = getStateSlice('users') || new Map();
    for (const [_, user] of users) {
        if (user.username && !userCache.has(user.username.toLowerCase())) {
            userCache.set(user.username.toLowerCase(), user);
        }
    }
}

/**
 * Obtiene sugerencias de autocompletado para comandos
 * @param {string} partial - Texto parcial del comando
 * @returns {Array} Array de sugerencias
 */
export function getCommandSuggestions(partial) {
    if (!COMMAND_CONFIG.enableAutoComplete || !partial) return [];
    
    const cleanPartial = partial.startsWith('/') ? partial.substring(1).toLowerCase() : partial.toLowerCase();
    const suggestions = [];
    
    for (const [key, command] of Object.entries(AVAILABLE_COMMANDS)) {
        // Coincidencia por nombre principal
        if (key.toLowerCase().startsWith(cleanPartial)) {
            suggestions.push({
                type: 'command',
                text: `/${key}`,
                description: command.description,
                usage: command.usage,
                command: command
            });
        }
        
        // Coincidencia por aliases
        for (const alias of command.aliases) {
            if (alias.toLowerCase().startsWith(cleanPartial) && alias !== key) {
                suggestions.push({
                    type: 'command',
                    text: `/${alias}`,
                    description: command.description,
                    usage: command.usage,
                    command: command
                });
            }
        }
    }
    
    // Limitar y ordenar sugerencias
    return suggestions
        .slice(0, 10)
        .sort((a, b) => a.text.localeCompare(b.text));
}

/**
 * Obtiene sugerencias de autocompletado para menciones
 * @param {string} partial - Texto parcial de la mención
 * @returns {Array} Array de sugerencias de usuarios
 */
export function getMentionSuggestions(partial) {
    if (!COMMAND_CONFIG.enableAutoComplete || !partial) return [];
    
    updateUserCache();
    
    const cleanPartial = partial.startsWith('@') ? partial.substring(1).toLowerCase() : partial.toLowerCase();
    const suggestions = [];
    
    for (const [username, user] of userCache) {
        if (username.startsWith(cleanPartial)) {
            suggestions.push({
                type: 'mention',
                text: `@${user.username}`,
                displayName: user.displayName || user.username,
                username: user.username,
                isOnline: user.status === 'online',
                user: user
            });
        }
    }
    
    return suggestions
        .slice(0, 8)
        .sort((a, b) => {
            // Usuarios en línea primero
            if (a.isOnline && !b.isOnline) return -1;
            if (!a.isOnline && b.isOnline) return 1;
            return a.username.localeCompare(b.username);
        });
}

// =========================
// HISTORIAL DE COMANDOS
// =========================

/**
 * Añade un comando al historial
 * @param {string} command - Comando ejecutado
 */
export function addToCommandHistory(command) {
    if (!command || !isCommand(command)) return;
    
    // Evitar duplicados consecutivos
    if (commandHistory.length > 0 && commandHistory[commandHistory.length - 1] === command) {
        return;
    }
    
    commandHistory.push(command);
    
    // Limitar tamaño del historial
    if (commandHistory.length > COMMAND_CONFIG.maxHistorySize) {
        commandHistory = commandHistory.slice(-COMMAND_CONFIG.maxHistorySize);
    }
    
    // Persistir historial
    saveCommandHistory([...commandHistory]);
}

/**
 * Obtiene el historial de comandos
 * @returns {Array} Array de comandos ejecutados
 */
export function getCommandHistory() {
    return [...commandHistory];
}

/**
 * Obtiene un comando del historial por índice
 * @param {number} index - Índice del comando (negativo para contar desde el final)
 * @returns {string|null} Comando o null si no existe
 */
export function getCommandFromHistory(index) {
    if (index < 0) {
        index = commandHistory.length + index;
    }
    
    return commandHistory[index] || null;
}

/**
 * Limpia el historial de comandos
 */
export function clearCommandHistory() {
    commandHistory = [];
    saveCommandHistory([]);
    console.log('🧹 Historial de comandos limpiado');
}

// =========================
// UTILIDADES DE INFORMACIÓN
// =========================

/**
 * Obtiene información de ayuda para un comando
 * @param {string} commandName - Nombre del comando
 * @returns {Object|null} Información de ayuda
 */
export function getCommandHelp(commandName) {
    const command = findCommand(commandName);
    if (!command) return null;
    
    return {
        name: command.name,
        aliases: command.aliases,
        description: command.description,
        usage: command.usage,
        category: command.category,
        examples: generateCommandExamples(command)
    };
}

/**
 * Obtiene lista de todas las categorías de comandos
 * @returns {Object} Comandos agrupados por categoría
 */
export function getCommandsByCategory() {
    const categories = {};
    
    for (const [key, command] of Object.entries(AVAILABLE_COMMANDS)) {
        if (!categories[command.category]) {
            categories[command.category] = [];
        }
        
        categories[command.category].push({
            key,
            ...command
        });
    }
    
    return categories;
}

/**
 * Genera ejemplos de uso para un comando
 * @param {Object} command - Definición del comando
 * @returns {Array} Array de ejemplos
 */
function generateCommandExamples(command) {
    const examples = [];
    
    switch (command.name) {
        case 'whisper':
            examples.push('/w juan Hola, ¿cómo estás?');
            examples.push('/whisper maria ¿Vienes a la reunión?');
            break;
        case 'help':
            examples.push('/help');
            examples.push('/help whisper');
            break;
        case 'me':
            examples.push('/me está escribiendo código');
            examples.push('/me sonríe');
            break;
        case 'status':
            examples.push('/status away');
            examples.push('/status busy');
            break;
        case 'mute':
            examples.push('/mute usuario123');
            examples.push('/mute chat_spam 1hour');
            break;
        default:
            examples.push(command.usage);
    }
    
    return examples;
}

// =========================
// CONFIGURACIÓN
// =========================

/**
 * Configura el sistema de comandos
 * @param {Object} options - Opciones de configuración
 */
export function configureCommands(options) {
    Object.assign(COMMAND_CONFIG, options);
    console.log('🔧 Configuración de comandos actualizada:', COMMAND_CONFIG);
}

/**
 * Registra un nuevo comando personalizado
 * @param {string} name - Nombre del comando
 * @param {Object} definition - Definición del comando
 */
export function registerCommand(name, definition) {
    AVAILABLE_COMMANDS[name] = {
        name: name,
        aliases: [name],
        description: 'Comando personalizado',
        usage: `/${name}`,
        minArgs: 0,
        category: 'custom',
        requiresTarget: false,
        ...definition
    };
    
    console.log(`📝 Comando personalizado registrado: ${name}`, AVAILABLE_COMMANDS[name]);
}

/**
 * Inicializa el sistema de comandos
 * @param {Array} savedHistory - Historial guardado previamente
 */
export function initCommands(savedHistory = []) {
    console.log('⌨️ Inicializando sistema de comandos...');
    
    // Restaurar historial si existe
    if (savedHistory && Array.isArray(savedHistory)) {
        commandHistory = savedHistory.slice(-COMMAND_CONFIG.maxHistorySize);
        console.log(`📋 ${commandHistory.length} comandos restaurados del historial`);
    }
    
    // Actualizar cache de usuarios
    updateUserCache();
    
    console.log('✅ Sistema de comandos inicializado');
    console.log('Configuración:', COMMAND_CONFIG);
    console.log('Comandos disponibles:', Object.keys(AVAILABLE_COMMANDS).length);
}

// Debug global
if (typeof window !== 'undefined') {
    window.__COMMANDS_DEBUG__ = {
        parse: parseCommand,
        mentions: extractMentions,
        suggestions: {
            commands: getCommandSuggestions,
            mentions: getMentionSuggestions
        },
        history: getCommandHistory,
        help: getCommandHelp,
        categories: getCommandsByCategory,
        config: () => COMMAND_CONFIG,
        available: () => AVAILABLE_COMMANDS
    };
}

console.log('Módulo commands.js cargado correctamente');