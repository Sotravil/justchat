/**
 * accessibility.js - Sistema de accesibilidad
 * 
 * Gestiona navegación por teclado, focus management, ARIA labels,
 * reducción de movimiento y otras funcionalidades de accesibilidad.
 * Compatible con lectores de pantalla y dispositivos de asistencia.
 */

// Estado de accesibilidad
let accessibilityState = {
    keyboardNavigation: false,
    focusRing: true,
    reduceMotion: false,
    screenReader: false,
    highContrast: false,
    fontSize: 'normal',
    announcementsEnabled: true
};

// Elementos de focus trap para modales
let focusTrapStack = [];

// Historial de focus para restauración
let focusHistory = [];

// =========================
// DETECCIÓN DE PREFERENCIAS
// =========================

/**
 * Detecta las preferencias de accesibilidad del usuario
 */
function detectAccessibilityPreferences() {
    // Detectar preferencia de movimiento reducido
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    accessibilityState.reduceMotion = prefersReducedMotion.matches;
    
    // Detectar alto contraste
    const prefersHighContrast = window.matchMedia('(prefers-contrast: high)');
    accessibilityState.highContrast = prefersHighContrast.matches;
    
    // Detectar lector de pantalla (heurística)
    accessibilityState.screenReader = detectScreenReader();
    
    // Escuchar cambios en las preferencias
    prefersReducedMotion.addEventListener('change', (e) => {
        accessibilityState.reduceMotion = e.matches;
        applyMotionPreferences();
        announceChange('Preferencia de movimiento actualizada');
    });
    
    prefersHighContrast.addEventListener('change', (e) => {
        accessibilityState.highContrast = e.matches;
        applyContrastPreferences();
        announceChange('Preferencia de contraste actualizada');
    });
    
    console.log('Preferencias de accesibilidad detectadas:', accessibilityState);
}

/**
 * Detecta si hay un lector de pantalla activo (heurística)
 */
function detectScreenReader() {
    // Heurísticas para detectar lectores de pantalla
    const indicators = [
        // Detectar si hay elementos con aria-live siendo leídos
        !!document.querySelector('[aria-live]'),
        // Detectar navegación solo por teclado
        window.navigator.userAgent.includes('NVDA') ||
        window.navigator.userAgent.includes('JAWS') ||
        window.navigator.userAgent.includes('VoiceOver'),
        // Detectar si el usuario nunca usa el mouse
        !('onmousedown' in window)
    ];
    
    return indicators.some(indicator => indicator);
}

// =========================
// GESTIÓN DE FOCUS
// =========================

/**
 * Establece el focus en un elemento de forma segura
 */
export function setFocus(element, options = {}) {
    if (!element) return false;
    
    const {
        preventScroll = false,
        restoreFocus = true,
        announce = false
    } = options;
    
    try {
        // Guardar elemento actual para restauración
        if (restoreFocus && document.activeElement) {
            focusHistory.push(document.activeElement);
        }
        
        element.focus({ preventScroll });
        
        // Anunciar cambio de focus si es necesario
        if (announce && accessibilityState.announcementsEnabled) {
            const announcement = element.getAttribute('aria-label') || 
                               element.textContent || 
                               'Elemento enfocado';
            announceToScreenReader(announcement);
        }
        
        return true;
    } catch (error) {
        console.warn('Error estableciendo focus:', error);
        return false;
    }
}

/**
 * Restaura el focus al elemento anterior
 */
export function restoreFocus() {
    if (focusHistory.length > 0) {
        const previousElement = focusHistory.pop();
        if (previousElement && document.contains(previousElement)) {
            setFocus(previousElement, { restoreFocus: false });
            return true;
        }
    }
    return false;
}

/**
 * Hace que un elemento sea focuseable temporalmente
 */
export function makeFocusable(element, tabIndex = -1) {
    if (!element) return;
    
    element.setAttribute('tabindex', tabIndex.toString());
    
    // Remover tabindex después del blur
    const removeTabIndex = () => {
        element.removeAttribute('tabindex');
        element.removeEventListener('blur', removeTabIndex);
    };
    
    element.addEventListener('blur', removeTabIndex, { once: true });
}

/**
 * Encuentra el siguiente elemento focuseable
 */
export function findNextFocusable(currentElement, direction = 'forward') {
    const focusableElements = getFocusableElements();
    const currentIndex = Array.from(focusableElements).indexOf(currentElement);
    
    if (currentIndex === -1) return null;
    
    if (direction === 'forward') {
        return focusableElements[currentIndex + 1] || focusableElements[0];
    } else {
        return focusableElements[currentIndex - 1] || focusableElements[focusableElements.length - 1];
    }
}

/**
 * Obtiene todos los elementos focuseables en el documento
 */
function getFocusableElements(container = document) {
    const focusableSelectors = [
        'a[href]',
        'button:not([disabled])',
        'input:not([disabled])',
        'textarea:not([disabled])',
        'select:not([disabled])',
        '[tabindex]:not([tabindex="-1"])',
        '[contenteditable="true"]'
    ];
    
    return container.querySelectorAll(focusableSelectors.join(','));
}

// =========================
// FOCUS TRAP PARA MODALES
// =========================

/**
 * Crea un focus trap en un contenedor
 */
export function createFocusTrap(container) {
    if (!container) return null;
    
    const focusableElements = getFocusableElements(container);
    if (focusableElements.length === 0) return null;
    
    const firstElement = focusableElements[0];
    const lastElement = focusableElements[focusableElements.length - 1];
    
    const trapFocus = (e) => {
        if (e.key !== 'Tab') return;
        
        if (e.shiftKey) {
            if (document.activeElement === firstElement) {
                e.preventDefault();
                setFocus(lastElement);
            }
        } else {
            if (document.activeElement === lastElement) {
                e.preventDefault();
                setFocus(firstElement);
            }
        }
    };
    
    const trap = {
        container,
        activate() {
            container.addEventListener('keydown', trapFocus);
            setFocus(firstElement);
            focusTrapStack.push(this);
        },
        deactivate() {
            container.removeEventListener('keydown', trapFocus);
            const index = focusTrapStack.indexOf(this);
            if (index > -1) {
                focusTrapStack.splice(index, 1);
            }
            restoreFocus();
        }
    };
    
    return trap;
}

/**
 * Desactiva el focus trap activo
 */
export function deactivateCurrentFocusTrap() {
    if (focusTrapStack.length > 0) {
        const currentTrap = focusTrapStack[focusTrapStack.length - 1];
        currentTrap.deactivate();
    }
}

// =========================
// NAVEGACIÓN POR TECLADO
// =========================

/**
 * Configura la navegación por teclado global
 */
function setupKeyboardNavigation() {
    // Detectar uso del teclado
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Tab') {
            accessibilityState.keyboardNavigation = true;
            document.body.setAttribute('data-keyboard-navigation', 'true');
        }
    });
    
    // Detectar uso del mouse
    document.addEventListener('mousedown', () => {
        accessibilityState.keyboardNavigation = false;
        document.body.removeAttribute('data-keyboard-navigation');
    });
    
    // Atajos de teclado específicos de la aplicación
    document.addEventListener('keydown', (e) => {
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
            return; // No interceptar en campos de texto
        }
        
        handleGlobalKeyboardShortcuts(e);
    });
}

/**
 * Maneja los atajos de teclado globales
 */
function handleGlobalKeyboardShortcuts(e) {
    const { ctrlKey, metaKey, altKey, shiftKey, key } = e;
    const modifier = ctrlKey || metaKey;
    
    // Ctrl/Cmd + K: Buscar
    if (modifier && key === 'k') {
        e.preventDefault();
        focusSearchInput();
        announceChange('Búsqueda enfocada');
        return;
    }
    
    // Alt + ↑/↓: Navegar entre chats
    if (altKey && (key === 'ArrowUp' || key === 'ArrowDown')) {
        e.preventDefault();
        navigateChats(key === 'ArrowUp' ? 'up' : 'down');
        return;
    }
    
    // Escape: Cerrar modales o limpiar estado
    if (key === 'Escape') {
        handleEscapeKey();
        return;
    }
    
    // F6: Navegar entre regiones principales
    if (key === 'F6') {
        e.preventDefault();
        navigateRegions(shiftKey ? 'backward' : 'forward');
        return;
    }
    
    // Ctrl/Cmd + Enter: Enviar mensaje en chat activo
    if (modifier && key === 'Enter') {
        const chatInput = document.querySelector('.chat-input:focus');
        if (chatInput) {
            e.preventDefault();
            triggerSendMessage();
        }
    }
}

/**
 * Enfoca el input de búsqueda
 */
function focusSearchInput() {
    const searchInput = document.querySelector('#search-input, [aria-label*="búsqueda" i], [aria-label*="search" i]');
    if (searchInput) {
        setFocus(searchInput, { announce: true });
    }
}

/**
 * Navega entre chats usando teclado
 */
function navigateChats(direction) {
    const chatItems = document.querySelectorAll('.list-item[data-chat-id]');
    if (chatItems.length === 0) return;
    
    const currentActive = document.querySelector('.list-item.active');
    let nextIndex = 0;
    
    if (currentActive) {
        const currentIndex = Array.from(chatItems).indexOf(currentActive);
        if (direction === 'up') {
            nextIndex = currentIndex > 0 ? currentIndex - 1 : chatItems.length - 1;
        } else {
            nextIndex = currentIndex < chatItems.length - 1 ? currentIndex + 1 : 0;
        }
    }
    
    const nextChat = chatItems[nextIndex];
    nextChat.click();
    setFocus(nextChat, { announce: true });
}

/**
 * Maneja la tecla Escape
 */
function handleEscapeKey() {
    // Cerrar modal activo
    const modal = document.querySelector('.modal-overlay.active');
    if (modal) {
        const closeBtn = modal.querySelector('.modal-close, .btn[data-dismiss]');
        if (closeBtn) {
            closeBtn.click();
        }
        return;
    }
    
    // Desactivar focus trap
    deactivateCurrentFocusTrap();
    
    // Limpiar reply state
    const replyBar = document.querySelector('.reply-bar.active');
    if (replyBar) {
        const closeBtn = replyBar.querySelector('.reply-bar-close');
        if (closeBtn) {
            closeBtn.click();
        }
    }
}

/**
 * Navega entre regiones principales de la app
 */
function navigateRegions(direction) {
    const regions = [
        document.querySelector('.sidebar'),
        document.querySelector('.main-content'),
        document.querySelector('.chat-input')
    ].filter(Boolean);
    
    const currentRegion = regions.find(region => region.contains(document.activeElement));
    const currentIndex = currentRegion ? regions.indexOf(currentRegion) : -1;
    
    let nextIndex;
    if (direction === 'forward') {
        nextIndex = currentIndex < regions.length - 1 ? currentIndex + 1 : 0;
    } else {
        nextIndex = currentIndex > 0 ? currentIndex - 1 : regions.length - 1;
    }
    
    const nextRegion = regions[nextIndex];
    const focusableInRegion = getFocusableElements(nextRegion);
    if (focusableInRegion.length > 0) {
        setFocus(focusableInRegion[0], { announce: true });
    }
}

/**
 * Dispara el envío de mensaje
 */
function triggerSendMessage() {
    const sendButton = document.querySelector('.chat-send-btn');
    if (sendButton && !sendButton.disabled) {
        sendButton.click();
    }
}

// =========================
// ANUNCIOS PARA LECTORES DE PANTALLA
// =========================

/**
 * Anuncia un mensaje al lector de pantalla
 */
export function announceToScreenReader(message, priority = 'polite') {
    if (!accessibilityState.announcementsEnabled) return;
    
    const announcer = getOrCreateAnnouncer(priority);
    
    // Limpiar y establecer nuevo mensaje
    announcer.textContent = '';
    setTimeout(() => {
        announcer.textContent = message;
    }, 10);
    
    console.log(`📢 Anunciado (${priority}):`, message);
}

/**
 * Obtiene o crea el elemento anunciador
 */
function getOrCreateAnnouncer(priority) {
    let announcer = document.querySelector(`#sr-announcements[aria-live="${priority}"]`);
    
    if (!announcer) {
        announcer = document.createElement('div');
        announcer.id = 'sr-announcements';
        announcer.className = 'sr-only';
        announcer.setAttribute('aria-live', priority);
        announcer.setAttribute('aria-atomic', 'true');
        document.body.appendChild(announcer);
    }
    
    return announcer;
}

/**
 * Anuncia un cambio en el estado de la aplicación
 */
export function announceChange(message) {
    announceToScreenReader(message, 'polite');
}

/**
 * Anuncia una alerta importante
 */
export function announceAlert(message) {
    announceToScreenReader(message, 'assertive');
}

/**
 * Anuncia el número de mensajes no leídos
 */
export function announceUnreadCount(count) {
    if (count > 0) {
        const message = `${count} mensaje${count > 1 ? 's' : ''} no leído${count > 1 ? 's' : ''}`;
        announceChange(message);
    }
}

// =========================
// MEJORAS DE ARIA
// =========================

/**
 * Mejora los atributos ARIA de un elemento
 */
export function enhanceAriaAttributes(element, options = {}) {
    if (!element) return;
    
    const {
        role,
        label,
        description,
        expanded,
        selected,
        current,
        live,
        atomic
    } = options;
    
    if (role) element.setAttribute('role', role);
    if (label) element.setAttribute('aria-label', label);
    if (description) element.setAttribute('aria-describedby', description);
    if (expanded !== undefined) element.setAttribute('aria-expanded', expanded.toString());
    if (selected !== undefined) element.setAttribute('aria-selected', selected.toString());
    if (current) element.setAttribute('aria-current', current);
    if (live) element.setAttribute('aria-live', live);
    if (atomic !== undefined) element.setAttribute('aria-atomic', atomic.toString());
}

/**
 * Configura atributos ARIA para listas
 */
export function setupListAria(listElement, itemSelector) {
    if (!listElement) return;
    
    enhanceAriaAttributes(listElement, { role: 'list' });
    
    const items = listElement.querySelectorAll(itemSelector);
    items.forEach((item, index) => {
        enhanceAriaAttributes(item, { 
            role: 'listitem',
            label: `Elemento ${index + 1} de ${items.length}`
        });
    });
}

/**
 * Configura ARIA para navegación
 */
export function setupNavigationAria(navElement) {
    if (!navElement) return;
    
    enhanceAriaAttributes(navElement, { 
        role: 'navigation',
        label: 'Navegación principal'
    });
    
    const links = navElement.querySelectorAll('a, button');
    links.forEach(link => {
        if (!link.getAttribute('aria-label') && !link.textContent.trim()) {
            console.warn('Enlace de navegación sin etiqueta accesible:', link);
        }
    });
}

// =========================
// APLICACIÓN DE PREFERENCIAS
// =========================

/**
 * Aplica las preferencias de movimiento
 */
function applyMotionPreferences() {
    const rootElement = document.documentElement;
    
    if (accessibilityState.reduceMotion) {
        rootElement.setAttribute('data-reduce-motion', 'true');
        // Reducir duración de transiciones CSS
        document.body.style.setProperty('--transition-fast', '0.05s');
        document.body.style.setProperty('--transition-base', '0.1s');
        document.body.style.setProperty('--transition-slow', '0.15s');
    } else {
        rootElement.removeAttribute('data-reduce-motion');
        // Restaurar duraciones normales
        document.body.style.removeProperty('--transition-fast');
        document.body.style.removeProperty('--transition-base');
        document.body.style.removeProperty('--transition-slow');
    }
}

/**
 * Aplica las preferencias de contraste
 */
function applyContrastPreferences() {
    const rootElement = document.documentElement;
    
    if (accessibilityState.highContrast) {
        rootElement.setAttribute('data-high-contrast', 'true');
    } else {
        rootElement.removeAttribute('data-high-contrast');
    }
}

/**
 * Ajusta el tamaño de fuente
 */
export function setFontSize(size) {
    const validSizes = ['small', 'normal', 'large', 'xlarge'];
    if (!validSizes.includes(size)) return;
    
    accessibilityState.fontSize = size;
    document.body.setAttribute('data-font-size', size);
    
    announceChange(`Tamaño de fuente cambiado a ${size}`);
}

// =========================
// VALIDACIÓN DE ACCESIBILIDAD
// =========================

/**
 * Valida la accesibilidad de un elemento
 */
export function validateAccessibility(element) {
    const issues = [];
    
    // Verificar elementos interactivos sin etiquetas
    if (element.matches('button, input, select, textarea, a')) {
        const hasLabel = element.getAttribute('aria-label') || 
                        element.getAttribute('aria-labelledby') ||
                        element.textContent.trim() ||
                        (element.type === 'submit' && element.value);
        
        if (!hasLabel) {
            issues.push('Elemento interactivo sin etiqueta accesible');
        }
    }
    
    // Verificar contraste de color (básico)
    const styles = window.getComputedStyle(element);
    const color = styles.color;
    const backgroundColor = styles.backgroundColor;
    
    if (color && backgroundColor && !hasGoodContrast(color, backgroundColor)) {
        issues.push('Posible problema de contraste de color');
    }
    
    // Verificar imágenes sin alt
    if (element.tagName === 'IMG' && !element.hasAttribute('alt')) {
        issues.push('Imagen sin texto alternativo');
    }
    
    return issues;
}

/**
 * Verifica si hay buen contraste entre colores (simplificado)
 */
function hasGoodContrast(color1, color2) {
    // Implementación simplificada - en producción usar una librería especializada
    return color1 !== color2 && color1 !== 'transparent' && color2 !== 'transparent';
}

// =========================
// INICIALIZACIÓN
// =========================

/**
 * Inicializa el sistema de accesibilidad
 */
export function initAccessibility() {
    console.log('🔧 Inicializando sistema de accesibilidad...');
    
    // Detectar preferencias
    detectAccessibilityPreferences();
    
    // Configurar navegación por teclado
    setupKeyboardNavigation();
    
    // Aplicar preferencias iniciales
    applyMotionPreferences();
    applyContrastPreferences();
    
    // Configurar ARIA en elementos principales
    setTimeout(() => {
        setupNavigationAria(document.querySelector('.sidebar nav'));
        setupListAria(document.querySelector('.chats-list'), '.list-item');
        setupListAria(document.querySelector('.friends-grid'), '.friend-card');
    }, 100);
    
    // Anunciar que la aplicación está lista
    setTimeout(() => {
        announceChange('Aplicación de chat cargada y lista para usar');
    }, 1000);
    
    console.log('✅ Sistema de accesibilidad inicializado');
    console.log('Estado inicial:', accessibilityState);
}

/**
 * Obtiene el estado actual de accesibilidad
 */
export function getAccessibilityState() {
    return { ...accessibilityState };
}

/**
 * Configura opciones de accesibilidad
 */
export function setAccessibilityOptions(options) {
    Object.assign(accessibilityState, options);
    
    if (options.announcements !== undefined) {
        accessibilityState.announcementsEnabled = options.announcements;
    }
    
    if (options.fontSize) {
        setFontSize(options.fontSize);
    }
    
    console.log('Opciones de accesibilidad actualizadas:', accessibilityState);
}

// Exportar para debugging
if (typeof window !== 'undefined') {
    window.__ACCESSIBILITY_DEBUG__ = {
        state: () => accessibilityState,
        announce: announceToScreenReader,
        validateElement: validateAccessibility,
        focusHistory: () => focusHistory
    };
}

console.log('Módulo accessibility.js cargado correctamente');