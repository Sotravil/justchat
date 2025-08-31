/**
 * main.js - Punto de entrada principal de la aplicación
 * 
 * Bootstrapea toda la aplicación, inicializa módulos en el orden correcto,
 * carga datos guardados, configura el router y maneja el estado inicial.
 * Actúa como orquestador principal de todos los sistemas.
 */

// Importaciones principales - orden importante para dependencias
import { 
    initializeState, 
    subscribe, 
    getState, 
    getStateSlice,
    loginUser,
    logoutUser,
    setCurrentView,
    debugState
} from './state.js';

import { 
    initStorage, 
    loadUser, 
    loadSettings, 
    loadChats, 
    loadGroups, 
    loadFriends, 
    loadMutes, 
    loadLinkPreviews,
    loadBotsConfig,
    loadCommandHistory,
    saveUser,
    saveSettings,
    createBackup,
    getStorageStats
} from './storage.js';

import { initAccessibility } from './accessibility.js';
import { initializeHooks, configureHooks } from './hooks.js';
import { initNotifications } from './notifications.js';
import { initMutes } from './mutes.js';
import { initLinkPreviews } from './link-preview.mock.js';
import { initMediaMock } from './media.mock.js';
import { initCommands } from './commands.js';
import { initChatSystem } from './chat.js';
import { initBots } from './bots.js';
import { initUI } from './ui.js';

// Estado de la aplicación principal
let appInitialized = false;
let loadingSteps = [];

// Configuración de la aplicación
const APP_CONFIG = {
    version: '1.0.0',
    name: 'SoTraVil Chat',
    environment: 'development',
    debug: true,
    autoLogin: false, // Para desarrollo
    autoBackup: true,
    backupInterval: 30 * 60 * 1000, // 30 minutos
    features: {
        bots: true,
        linkPreviews: true,
        mediaSupport: true,
        notifications: true,
        accessibility: true
    }
};

// Timers para funcionalidades de la app
const appTimers = {
    autoSave: null,
    backup: null,
    heartbeat: null
};

// =========================
// INICIALIZACIÓN PRINCIPAL
// =========================

/**
 * Punto de entrada principal - se ejecuta cuando el DOM está listo
 */
async function initializeApp() {
    if (appInitialized) {
        console.warn('⚠️ La aplicación ya está inicializada');
        return;
    }
    
    console.log(`🚀 Inicializando ${APP_CONFIG.name} v${APP_CONFIG.version}`);
    console.log('Entorno:', APP_CONFIG.environment);
    
    try {
        // Mostrar splash screen o loading
        showLoadingScreen();
        
        // Inicializar en orden específico por dependencias
        await initializeCore();
        await initializeStorage();
        await initializeServices();
        await initializeUI();
        await loadUserData();
        await finalizeInitialization();
        
        appInitialized = true;
        console.log('✅ Aplicación inicializada correctamente');
        
        // Ocultar loading screen
        hideLoadingScreen();
        
        // Ejecutar post-inicialización
        await postInitialization();
        
    } catch (error) {
        console.error('❌ Error crítico durante la inicialización:', error);
        showCriticalError(error);
    }
}

/**
 * Inicializa sistemas core básicos
 */
async function initializeCore() {
    addLoadingStep('Inicializando sistemas core...');
    
    // Estado global - debe ser primero
    initializeState();
    
    // Hooks para futuras integraciones
    if (APP_CONFIG.features.hooks !== false) {
        initializeHooks();
        configureHooks({
            enableLogging: APP_CONFIG.debug,
            enableMockResponses: true
        });
    }
    
    // Accesibilidad
    if (APP_CONFIG.features.accessibility) {
        initAccessibility();
    }
    
    console.log('✅ Sistemas core inicializados');
}

/**
 * Inicializa sistema de almacenamiento
 */
async function initializeStorage() {
    addLoadingStep('Configurando almacenamiento...');
    
    const storageInitialized = initStorage();
    if (!storageInitialized) {
        throw new Error('No se pudo inicializar el sistema de almacenamiento');
    }
    
    console.log('✅ Sistema de almacenamiento listo');
}

/**
 * Inicializa servicios de la aplicación
 */
async function initializeServices() {
    addLoadingStep('Inicializando servicios...');
    
    // Notificaciones
    if (APP_CONFIG.features.notifications) {
        initNotifications();
    }
    
    // Sistema de mutes
    initMutes();
    
    // Comandos de chat
    const savedCommandHistory = loadCommandHistory();
    initCommands(savedCommandHistory);
    
    // Sistema de chat
    initChatSystem();
    
    // Mock services
    if (APP_CONFIG.features.linkPreviews) {
        initLinkPreviews();
    }
    
    if (APP_CONFIG.features.mediaSupport) {
        initMediaMock();
    }
    
    // Bots (después de chat)
    if (APP_CONFIG.features.bots) {
        const savedBotsConfig = loadBotsConfig();
        initBots(savedBotsConfig);
    }
    
    console.log('✅ Servicios inicializados');
}

/**
 * Inicializa interfaz de usuario
 */
async function initializeServices() {
    addLoadingStep('Preparando interfaz...');
    
    // UI debe ser último antes de cargar datos
    initUI();
    
    // Configurar router simple
    setupRouter();
    
    // Configurar eventos globales
    setupGlobalEventHandlers();
    
    console.log('✅ Interfaz lista');
}

/**
 * Carga datos del usuario desde almacenamiento
 */
async function loadUserData() {
    addLoadingStep('Cargando datos de usuario...');
    
    try {
        // Cargar configuración
        const savedSettings = loadSettings();
        if (savedSettings && Object.keys(savedSettings).length > 0) {
            updateState({
                'settings': { ...getStateSlice('settings'), ...savedSettings }
            });
            console.log('📋 Configuración cargada');
        }
        
        // Cargar datos de usuario
        const savedUser = loadUser();
        if (savedUser && savedUser.username) {
            // Restaurar sesión del usuario
            const { updateState } = await import('./state.js');
            updateState({
                'user': { ...savedUser, isLoggedIn: true },
                'ui.currentView': 'dashboard'
            });
            
            console.log('👤 Sesión de usuario restaurada:', savedUser.username);
            
            // Cargar datos relacionados
            await loadUserRelatedData();
        } else {
            // No hay usuario guardado, mostrar login
            setCurrentView('login');
        }
        
    } catch (error) {
        console.warn('⚠️ Error cargando datos de usuario:', error);
        setCurrentView('login');
    }
}

/**
 * Carga datos relacionados al usuario logueado
 */
async function loadUserRelatedData() {
    const { updateState } = await import('./state.js');
    
    // Cargar chats
    const savedChats = loadChats();
    if (savedChats.size > 0) {
        updateState({ 'chats': savedChats });
        console.log(`💬 ${savedChats.size} chats cargados`);
    }
    
    // Cargar grupos
    const savedGroups = loadGroups();
    if (savedGroups.size > 0) {
        updateState({ 'groups': savedGroups });
        console.log(`👥 ${savedGroups.size} grupos cargados`);
    }
    
    // Cargar amigos
    const savedFriends = loadFriends();
    if (savedFriends.size > 0) {
        updateState({ 'friends': savedFriends });
        console.log(`👤 ${savedFriends.size} amigos cargados`);
    }
    
    // Cargar mutes
    const savedMutes = loadMutes();
    if (savedMutes.size > 0) {
        updateState({ 'mutes': savedMutes });
        console.log(`🔇 ${savedMutes.size} configuraciones de mute cargadas`);
    }
    
    // Cargar cache de link previews
    const savedPreviews = loadLinkPreviews();
    if (savedPreviews.size > 0) {
        updateState({ 'linkPreviews': savedPreviews });
        console.log(`🔗 ${savedPreviews.size} previews en cache`);
    }
}

/**
 * Finaliza la inicialización
 */
async function finalizeInitialization() {
    addLoadingStep('Finalizando...');
    
    // Configurar auto-guardado
    setupAutoSave();
    
    // Configurar backup automático
    if (APP_CONFIG.autoBackup) {
        setupAutoBackup();
    }
    
    // Configurar heartbeat para mantener la app viva
    setupHeartbeat();
    
    // Suscribirse a cambios críticos de estado
    subscribeToStateChanges();
    
    console.log('✅ Inicialización finalizada');
}

/**
 * Ejecuta tareas post-inicialización
 */
async function postInitialization() {
    // Mostrar estadísticas de almacenamiento si debug está activado
    if (APP_CONFIG.debug) {
        const storageStats = getStorageStats();
        console.log('📊 Estadísticas de almacenamiento:', storageStats);
    }
    
    // Auto-login para desarrollo
    if (APP_CONFIG.autoLogin && APP_CONFIG.environment === 'development') {
        const user = getStateSlice('user');
        if (!user?.isLoggedIn) {
            await handleAutoLogin();
        }
    }
    
    // Inicializar bots si el usuario está logueado y están habilitados
    const user = getStateSlice('user');
    const botsConfig = getStateSlice('bots');
    
    if (user?.isLoggedIn && botsConfig?.active) {
        setTimeout(() => {
            const { startBots } = import('./bots.js').then(module => {
                module.startBots();
            });
        }, 3000); // Delay para que todo esté estable
    }
    
    console.log('🎉 Aplicación lista para usar');
}

// =========================
// CONFIGURACIÓN DE SISTEMAS
// =========================

/**
 * Configura el router simple basado en hash
 */
function setupRouter() {
    // Router muy simple para manejar navegación
    window.addEventListener('hashchange', handleRouteChange);
    window.addEventListener('load', handleRouteChange);
    
    // Manejar navegación con History API
    window.addEventListener('popstate', (e) => {
        if (e.state && e.state.view) {
            setCurrentView(e.state.view);
        }
    });
}

/**
 * Maneja cambios de ruta
 */
function handleRouteChange() {
    const hash = window.location.hash.slice(1); // Remover #
    const validViews = ['dashboard', 'chats', 'groups', 'friends', 'profile', 'tools', 'about'];
    
    if (hash && validViews.includes(hash)) {
        const user = getStateSlice('user');
        if (user?.isLoggedIn) {
            setCurrentView(hash);
        } else {
            // Redirect a login si no está autenticado
            window.location.hash = '';
            setCurrentView('login');
        }
    }
}

/**
 * Configura manejadores de eventos globales
 */
function setupGlobalEventHandlers() {
    // Manejo de errores no capturados
    window.addEventListener('error', (e) => {
        console.error('❌ Error no capturado:', e.error);
        
        // Reportar error si hay sistema de telemetría
        reportError(e.error);
    });
    
    // Manejo de promesas rechazadas
    window.addEventListener('unhandledrejection', (e) => {
        console.error('❌ Promesa rechazada no manejada:', e.reason);
        reportError(e.reason);
        
        // Prevenir que aparezca en consola del navegador
        e.preventDefault();
    });
    
    // Manejo de visibilidad de la página
    document.addEventListener('visibilitychange', () => {
        const isHidden = document.hidden;
        console.log(`👁️ Página ${isHidden ? 'oculta' : 'visible'}`);
        
        if (!isHidden) {
            // Página visible, verificar actualizaciones
            checkForUpdates();
        }
    });
    
    // Manejo de cierre de página
    window.addEventListener('beforeunload', (e) => {
        handleBeforeUnload(e);
    });
    
    // Manejo de conexión/desconexión
    window.addEventListener('online', () => {
        console.log('🌐 Conexión restaurada');
        handleConnectionChange(true);
    });
    
    window.addEventListener('offline', () => {
        console.log('📵 Conexión perdida');
        handleConnectionChange(false);
    });
}

/**
 * Configura auto-guardado de datos críticos
 */
function setupAutoSave() {
    // Guardar datos cada 30 segundos
    appTimers.autoSave = setInterval(() => {
        saveAppData();
    }, 30000);
    
    console.log('💾 Auto-guardado configurado (30s)');
}

/**
 * Configura backup automático
 */
function setupAutoBackup() {
    // Crear backup cada 30 minutos
    appTimers.backup = setInterval(() => {
        const success = createBackup();
        if (success) {
            console.log('📦 Backup automático creado');
        }
    }, APP_CONFIG.backupInterval);
    
    console.log(`📦 Backup automático configurado (${APP_CONFIG.backupInterval / 60000}min)`);
}

/**
 * Configura heartbeat para mantener la aplicación activa
 */
function setupHeartbeat() {
    // Heartbeat cada 60 segundos
    appTimers.heartbeat = setInterval(() => {
        const { emitPing } = import('./hooks.js').then(module => {
            module.emitPing();
        });
    }, 60000);
    
    console.log('💓 Heartbeat configurado (60s)');
}

/**
 * Se suscribe a cambios críticos de estado
 */
function subscribeToStateChanges() {
    subscribe((state, changes) => {
        // Auto-guardar cuando cambian datos importantes
        const criticalPaths = [
            'user',
            'settings',
            'chats',
            'groups', 
            'friends',
            'mutes'
        ];
        
        const hasCriticalChanges = Object.keys(changes).some(path => 
            criticalPaths.some(criticalPath => path.startsWith(criticalPath))
        );
        
        if (hasCriticalChanges) {
            // Guardar después de un pequeño delay para agrupar cambios
            clearTimeout(appTimers.deferredSave);
            appTimers.deferredSave = setTimeout(() => {
                saveAppData();
            }, 1000);
        }
        
        // Manejar cambio de usuario (login/logout)
        if (changes['user.isLoggedIn']) {
            handleAuthenticationChange(changes['user.isLoggedIn'].newValue);
        }
    });
}

// =========================
// MANEJO DE DATOS
// =========================

/**
 * Guarda datos críticos de la aplicación
 */
function saveAppData() {
    try {
        const state = getState();
        
        // Guardar usuario
        if (state.user && state.user.isLoggedIn) {
            saveUser(state.user);
        }
        
        // Guardar configuración
        if (state.settings) {
            saveSettings(state.settings);
        }
        
        // Otros datos se guardan a través de sus respectivos módulos
        // via los event listeners que ya están configurados
        
        console.log('💾 Datos guardados automáticamente');
        
    } catch (error) {
        console.error('❌ Error guardando datos:', error);
    }
}

/**
 * Maneja cambios de autenticación
 * @param {boolean} isLoggedIn - Si el usuario está logueado
 */
function handleAuthenticationChange(isLoggedIn) {
    if (isLoggedIn) {
        console.log('🔐 Usuario autenticado');
        
        // Cargar datos del usuario
        loadUserRelatedData();
        
        // Navegar al dashboard
        if (getStateSlice('ui.currentView') === 'login') {
            setCurrentView('dashboard');
            window.location.hash = 'dashboard';
        }
        
    } else {
        console.log('🚪 Usuario desconectado');
        
        // Limpiar datos sensibles
        clearUserData();
        
        // Navegar al login
        setCurrentView('login');
        window.location.hash = '';
        
        // Detener bots
        const { stopBots } = import('./bots.js').then(module => {
            module.stopBots();
        });
    }
}

/**
 * Limpia datos del usuario al cerrar sesión
 */
function clearUserData() {
    // Limpiar timers
    if (appTimers.autoSave) {
        clearInterval(appTimers.autoSave);
        appTimers.autoSave = null;
    }
    
    // Los datos persistentes se mantienen para próxima sesión
    console.log('🧹 Datos de sesión limpiados');
}

// =========================
// MANEJO DE EVENTOS
// =========================

/**
 * Maneja el cierre de la página
 * @param {Event} e - Evento beforeunload
 */
function handleBeforeUnload(e) {
    // Guardar datos una última vez
    saveAppData();
    
    // Limpiar timers
    Object.values(appTimers).forEach(timer => {
        if (timer) clearInterval(timer);
    });
    
    // No mostrar confirmación a menos que haya datos sin guardar
    const hasUnsavedData = false; // TODO: implementar detección
    
    if (hasUnsavedData) {
        e.preventDefault();
        e.returnValue = '¿Estás seguro de que quieres salir? Hay cambios sin guardar.';
        return e.returnValue;
    }
}

/**
 * Maneja cambios de conexión
 * @param {boolean} isOnline - Si hay conexión
 */
function handleConnectionChange(isOnline) {
    // Actualizar estado de conexión en hooks
    const { connectionState } = import('./hooks.js').then(module => {
        module.connectionState.connected = isOnline;
    });
    
    // Mostrar notificación
    const { notifyInfo, notifyWarning } = import('./notifications.js').then(module => {
        if (isOnline) {
            module.notifyInfo('Conexión restaurada', 'Ya puedes usar todas las funciones');
        } else {
            module.notifyWarning('Sin conexión', 'Trabajando en modo offline');
        }
    });
}

/**
 * Verifica actualizaciones de la aplicación
 */
function checkForUpdates() {
    // En una aplicación real, verificaría updates del servidor
    console.log('🔄 Verificando actualizaciones...');
    
    // Por ahora solo logueamos
    if (APP_CONFIG.debug) {
        console.log(`ℹ️ Versión actual: ${APP_CONFIG.version}`);
    }
}

/**
 * Reporta errores a sistema de telemetría
 * @param {Error} error - Error a reportar
 */
function reportError(error) {
    // En una aplicación real, enviaría a servicio de logging
    if (APP_CONFIG.debug) {
        console.group('🐛 Error Report');
        console.error('Error:', error);
        console.error('Stack:', error.stack);
        console.error('User Agent:', navigator.userAgent);
        console.error('URL:', window.location.href);
        console.error('Timestamp:', new Date().toISOString());
        console.error('App State:', getState());
        console.groupEnd();
    }
}

// =========================
// AUTO-LOGIN PARA DESARROLLO
// =========================

/**
 * Realiza auto-login para desarrollo
 */
async function handleAutoLogin() {
    if (APP_CONFIG.environment !== 'development') return;
    
    console.log('🔧 Auto-login de desarrollo activado');
    
    const devUser = {
        username: 'developer',
        displayName: 'Developer User',
        bio: 'Usuario de desarrollo automático',
        isPublic: true
    };
    
    loginUser(devUser);
}

// =========================
// UI DE CARGA Y ERRORES
// =========================

/**
 * Muestra pantalla de carga
 */
function showLoadingScreen() {
    // Crear loading screen si no existe
    let loadingScreen = document.getElementById('loading-screen');
    
    if (!loadingScreen) {
        loadingScreen = document.createElement('div');
        loadingScreen.id = 'loading-screen';
        loadingScreen.innerHTML = `
            <div class="loading-container">
                <div class="loading-logo">
                    <h1>SoTraVil Chat</h1>
                </div>
                <div class="loading-progress">
                    <div class="spinner"></div>
                    <p id="loading-text">Inicializando...</p>
                </div>
                <div class="loading-steps" id="loading-steps">
                </div>
            </div>
        `;
        
        // Estilos inline para loading screen
        loadingScreen.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background: linear-gradient(135deg, #007bff 0%, #0056b3 100%);
            display: flex;
            align-items: center;
            justify-content: center;
            z-index: 10000;
            color: white;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        `;
        
        document.body.appendChild(loadingScreen);
    }
    
    loadingScreen.style.display = 'flex';
}

/**
 * Oculta pantalla de carga
 */
function hideLoadingScreen() {
    const loadingScreen = document.getElementById('loading-screen');
    if (loadingScreen) {
        loadingScreen.style.opacity = '0';
        loadingScreen.style.transition = 'opacity 0.5s ease-out';
        
        setTimeout(() => {
            loadingScreen.remove();
        }, 500);
    }
}

/**
 * Añade un paso a la pantalla de carga
 * @param {string} step - Descripción del paso
 */
function addLoadingStep(step) {
    loadingSteps.push(step);
    
    const loadingText = document.getElementById('loading-text');
    if (loadingText) {
        loadingText.textContent = step;
    }
    
    const stepsContainer = document.getElementById('loading-steps');
    if (stepsContainer) {
        stepsContainer.innerHTML = loadingSteps
            .map((s, i) => `<div class="step ${i === loadingSteps.length - 1 ? 'active' : 'completed'}">${s}</div>`)
            .join('');
    }
    
    console.log(`⏳ ${step}`);
}

/**
 * Muestra error crítico
 * @param {Error} error - Error crítico
 */
function showCriticalError(error) {
    hideLoadingScreen();
    
    const errorScreen = document.createElement('div');
    errorScreen.innerHTML = `
        <div class="error-container">
            <div class="error-icon">❌</div>
            <h1>Error Crítico</h1>
            <p>La aplicación no pudo inicializarse correctamente.</p>
            <details>
                <summary>Detalles técnicos</summary>
                <pre>${error.message}\n\n${error.stack}</pre>
            </details>
            <div class="error-actions">
                <button onclick="location.reload()" class="retry-btn">Reintentar</button>
                <button onclick="localStorage.clear(); location.reload()" class="reset-btn">Restablecer App</button>
            </div>
        </div>
    `;
    
    errorScreen.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: #dc3545;
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 10001;
        color: white;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        text-align: center;
        padding: 20px;
    `;
    
    document.body.appendChild(errorScreen);
}

// =========================
// API PÚBLICA PARA DEBUGGING
// =========================

/**
 * API de debugging para consola
 */
window.SoTraVilChat = {
    // Información de la app
    version: APP_CONFIG.version,
    config: APP_CONFIG,
    initialized: () => appInitialized,
    
    // Estado
    getState: getState,
    debugState: debugState,
    
    // Reinicio
    restart: () => location.reload(),
    reset: () => {
        if (confirm('¿Estás seguro? Esto borrará todos los datos.')) {
            localStorage.clear();
            location.reload();
        }
    },
    
    // Utilidades
    exportData: async () => {
        const { exportAllData } = await import('./storage.js');
        return exportAllData();
    },
    
    backup: async () => {
        const { createBackup } = await import('./storage.js');
        return createBackup();
    },
    
    stats: async () => {
        const { getStorageStats } = await import('./storage.js');
        return getStorageStats();
    },
    
    // Control de bots
    bots: {
        start: async () => {
            const { startBots } = await import('./bots.js');
            startBots();
        },
        stop: async () => {
            const { stopBots } = await import('./bots.js');
            stopBots();
        },
        stats: async () => {
            const { getBotsStats } = await import('./bots.js');
            return getBotsStats();
        }
    },
    
    // Herramientas de desarrollo
    dev: {
        autoLogin: handleAutoLogin,
        simulateError: () => {
            throw new Error('Error simulado para testing');
        },
        clearNotifications: async () => {
            const { clearAllNotifications } = await import('./notifications.js');
            clearAllNotifications();
        }
    }
};

// =========================
// INICIALIZACIÓN AL CARGAR
// =========================

// Esperar a que el DOM esté listo
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeApp);
} else {
    // DOM ya está listo
    initializeApp();
}

// Manejar recarga de página
window.addEventListener('beforeunload', () => {
    console.log('👋 Cerrando aplicación...');
});

// Log de bienvenida
console.log(`
🎉 ¡Bienvenido a ${APP_CONFIG.name}!

🔧 Comandos disponibles en consola:
• SoTraVilChat.getState() - Ver estado actual
• SoTraVilChat.debugState() - Debug completo del estado
• SoTraVilChat.exportData() - Exportar todos los datos
• SoTraVilChat.reset() - Restablecer aplicación
• SoTraVilChat.bots.start() - Iniciar bots
• SoTraVilChat.dev.autoLogin() - Login automático

📚 Versión: ${APP_CONFIG.version}
🏗️ Entorno: ${APP_CONFIG.environment}
`);

export default initializeApp;