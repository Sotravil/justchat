/**
 * link-preview.mock.js - Generador mock de previews de enlaces
 * 
 * Genera previews de enlaces simulados sin hacer llamadas de red reales.
 * Usa el dominio y patrones comunes para crear previews realistas.
 * Incluye cache para consistencia y rendimiento.
 */

import { getStateSlice, updateState } from './state.js';
import { saveLinkPreviews } from './storage.js';

// Cache de previews generados
const previewCache = new Map();

// Configuración del sistema de previews
const PREVIEW_CONFIG = {
    enableCache: true,
    cacheExpiration: 24 * 60 * 60 * 1000, // 24 horas
    simulateDelay: true,
    delayMs: 500,
    maxTitleLength: 100,
    maxDescriptionLength: 200,
    defaultImage: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMzIwIiBoZWlnaHQ9IjE2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMzIwIiBoZWlnaHQ9IjE2MCIgZmlsbD0iI2Y4ZjlmYSIvPjx0ZXh0IHg9IjE2MCIgeT0iODAiIGZvbnQtZmFtaWx5PSJBcmlhbCIgZm9udC1zaXplPSIxNCIgZmlsbD0iIzZjNzU3ZCIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZHk9IjAuM2VtIj5ObyBJbWFnZTwvdGV4dD48L3N2Zz4='
};

// Patrones para diferentes tipos de sitios web
const SITE_PATTERNS = {
    // Redes sociales
    'twitter.com': {
        type: 'social',
        titlePrefix: 'Tweet de',
        descriptionTemplate: 'Publicado en Twitter',
        color: '#1DA1F2',
        icon: '🐦'
    },
    'x.com': {
        type: 'social',
        titlePrefix: 'Post de',
        descriptionTemplate: 'Publicado en X',
        color: '#1DA1F2',
        icon: '🐦'
    },
    'facebook.com': {
        type: 'social',
        titlePrefix: 'Publicación de Facebook',
        descriptionTemplate: 'Compartido en Facebook',
        color: '#4267B2',
        icon: '👥'
    },
    'instagram.com': {
        type: 'social',
        titlePrefix: 'Instagram',
        descriptionTemplate: 'Foto compartida en Instagram',
        color: '#E4405F',
        icon: '📷'
    },
    'linkedin.com': {
        type: 'social',
        titlePrefix: 'LinkedIn',
        descriptionTemplate: 'Publicación profesional en LinkedIn',
        color: '#0077B5',
        icon: '💼'
    },
    'tiktok.com': {
        type: 'social',
        titlePrefix: 'TikTok',
        descriptionTemplate: 'Video viral en TikTok',
        color: '#FF0050',
        icon: '🎵'
    },
    
    // Plataformas de video
    'youtube.com': {
        type: 'video',
        titlePrefix: 'YouTube',
        descriptionTemplate: 'Video en YouTube',
        color: '#FF0000',
        icon: '🎥'
    },
    'youtu.be': {
        type: 'video',
        titlePrefix: 'YouTube',
        descriptionTemplate: 'Video en YouTube',
        color: '#FF0000',
        icon: '🎥'
    },
    'vimeo.com': {
        type: 'video',
        titlePrefix: 'Vimeo',
        descriptionTemplate: 'Video creativo en Vimeo',
        color: '#1AB7EA',
        icon: '🎬'
    },
    'twitch.tv': {
        type: 'video',
        titlePrefix: 'Twitch',
        descriptionTemplate: 'Stream en vivo en Twitch',
        color: '#9146FF',
        icon: '📺'
    },
    
    // Noticias y medios
    'github.com': {
        type: 'code',
        titlePrefix: 'GitHub',
        descriptionTemplate: 'Repositorio de código en GitHub',
        color: '#333',
        icon: '💻'
    },
    'stackoverflow.com': {
        type: 'code',
        titlePrefix: 'Stack Overflow',
        descriptionTemplate: 'Pregunta técnica en Stack Overflow',
        color: '#F58025',
        icon: '❓'
    },
    'reddit.com': {
        type: 'social',
        titlePrefix: 'Reddit',
        descriptionTemplate: 'Discusión en Reddit',
        color: '#FF5700',
        icon: '🗨️'
    },
    'medium.com': {
        type: 'article',
        titlePrefix: 'Medium',
        descriptionTemplate: 'Artículo publicado en Medium',
        color: '#00AB6C',
        icon: '📝'
    },
    
    // E-commerce
    'amazon.com': {
        type: 'shopping',
        titlePrefix: 'Amazon',
        descriptionTemplate: 'Producto en Amazon',
        color: '#FF9900',
        icon: '📦'
    },
    'ebay.com': {
        type: 'shopping',
        titlePrefix: 'eBay',
        descriptionTemplate: 'Artículo en subasta en eBay',
        color: '#E53238',
        icon: '🛒'
    },
    'mercadolibre.com': {
        type: 'shopping',
        titlePrefix: 'MercadoLibre',
        descriptionTemplate: 'Producto en MercadoLibre',
        color: '#FFE600',
        icon: '🏪'
    },
    
    // Música
    'spotify.com': {
        type: 'music',
        titlePrefix: 'Spotify',
        descriptionTemplate: 'Música en Spotify',
        color: '#1DB954',
        icon: '🎵'
    },
    'soundcloud.com': {
        type: 'music',
        titlePrefix: 'SoundCloud',
        descriptionTemplate: 'Track en SoundCloud',
        color: '#FF3300',
        icon: '🎧'
    },
    
    // Documentos
    'docs.google.com': {
        type: 'document',
        titlePrefix: 'Google Docs',
        descriptionTemplate: 'Documento compartido',
        color: '#4285F4',
        icon: '📄'
    },
    'drive.google.com': {
        type: 'document',
        titlePrefix: 'Google Drive',
        descriptionTemplate: 'Archivo compartido',
        color: '#34A853',
        icon: '💾'
    }
};

// Títulos y descripciones de ejemplo por categoría
const SAMPLE_CONTENT = {
    social: {
        titles: [
            'Increíble descubrimiento en ciencia',
            'Momento viral del día',
            'Reflexiones sobre tecnología',
            'Update importante de la industria',
            'Historia inspiradora para compartir'
        ],
        descriptions: [
            'Una publicación que está generando mucha conversación en redes sociales.',
            'Contenido viral que ya tiene miles de interacciones.',
            'Reflexiones interesantes sobre tendencias actuales.',
            'Actualización importante que todos están comentando.',
            'Historia que está tocando corazones en toda la plataforma.'
        ]
    },
    video: {
        titles: [
            'Tutorial paso a paso',
            'Video viral que tienes que ver',
            'Documental fascinante',
            'Review completo y honesto',
            'Stream en vivo ahora'
        ],
        descriptions: [
            'Video educativo con excelente contenido y producción de calidad.',
            'Contenido viral que está rompiendo récords de visualizaciones.',
            'Documental profundo sobre un tema muy interesante.',
            'Review detallado con pros y contras bien explicados.',
            'Transmisión en vivo con interacción de la comunidad.'
        ]
    },
    code: {
        titles: [
            'Proyecto open source innovador',
            'Solución a problema común',
            'Librería útil para desarrolladores',
            'Bug fix importante',
            'Nueva funcionalidad agregada'
        ],
        descriptions: [
            'Proyecto de código abierto con documentación completa y ejemplos.',
            'Solución elegante a un problema que muchos desarrolladores enfrentan.',
            'Herramienta que puede acelerar significativamente el desarrollo.',
            'Corrección importante para un bug crítico reportado.',
            'Nueva característica que mejora la funcionalidad del proyecto.'
        ]
    },
    article: {
        titles: [
            'Análisis profundo del tema',
            'Guía completa para principiantes',
            'Tendencias y predicciones',
            'Caso de estudio interesante',
            'Opinion controversial pero fundamentada'
        ],
        descriptions: [
            'Artículo bien investigado con fuentes confiables y análisis detallado.',
            'Guía paso a paso perfecta para quienes recién empiezan.',
            'Análisis de tendencias actuales con predicciones para el futuro.',
            'Estudio de caso real con lecciones aplicables.',
            'Opinión controversial pero bien argumentada y respaldada.'
        ]
    },
    shopping: {
        titles: [
            'Producto con excelentes reseñas',
            'Oferta limitada imperdible',
            'Lo más vendido en su categoría',
            'Producto recomendado por expertos',
            'Nuevo lanzamiento exclusivo'
        ],
        descriptions: [
            'Producto con calificación de 5 estrellas y cientos de reseñas positivas.',
            'Descuento especial por tiempo limitado en producto popular.',
            'El artículo más vendido con la mejor relación calidad-precio.',
            'Producto recomendado por profesionales y expertos de la industria.',
            'Lanzamiento exclusivo con características innovadoras.'
        ]
    },
    music: {
        titles: [
            'Canción que está sonando',
            'Álbum completo disponible',
            'Playlist para todas las ocasiones',
            'Artista emergente que debes conocer',
            'Clásico intemporal'
        ],
        descriptions: [
            'Track que está dominando las listas de reproducción.',
            'Álbum completo con canciones para todos los gustos.',
            'Playlist curada perfecta para el momento adecuado.',
            'Nuevo talento musical que está llamando la atención.',
            'Canción clásica que nunca pasa de moda.'
        ]
    },
    document: {
        titles: [
            'Documento colaborativo',
            'Presentación importante',
            'Hoja de cálculo con datos',
            'Informe detallado',
            'Archivo compartido'
        ],
        descriptions: [
            'Documento compartido para colaboración en tiempo real.',
            'Presentación con información importante y bien estructurada.',
            'Datos organizados en formato fácil de entender.',
            'Informe completo con análisis y conclusiones.',
            'Archivo disponible para descarga y uso compartido.'
        ]
    }
};

// =========================
// FUNCIONES DE GENERACIÓN
// =========================

/**
 * Extrae información básica de una URL
 * @param {string} url - URL a procesar
 * @returns {Object} Información extraída
 */
function parseUrl(url) {
    try {
        const urlObj = new URL(url);
        return {
            protocol: urlObj.protocol,
            hostname: urlObj.hostname,
            pathname: urlObj.pathname,
            search: urlObj.search,
            hash: urlObj.hash,
            domain: urlObj.hostname.replace(/^www\./, '')
        };
    } catch (error) {
        console.warn('Error parsing URL:', url, error);
        return null;
    }
}

/**
 * Obtiene el patrón de sitio web para un dominio
 * @param {string} domain - Dominio del sitio
 * @returns {Object} Patrón del sitio
 */
function getSitePattern(domain) {
    // Buscar coincidencia exacta
    if (SITE_PATTERNS[domain]) {
        return SITE_PATTERNS[domain];
    }
    
    // Buscar coincidencia parcial
    for (const [pattern, config] of Object.entries(SITE_PATTERNS)) {
        if (domain.includes(pattern) || pattern.includes(domain)) {
            return config;
        }
    }
    
    // Patrón por defecto
    return {
        type: 'article',
        titlePrefix: domain.charAt(0).toUpperCase() + domain.slice(1),
        descriptionTemplate: `Contenido de ${domain}`,
        color: '#6c757d',
        icon: '🌐'
    };
}

/**
 * Genera contenido aleatorio para un tipo específico
 * @param {string} type - Tipo de contenido
 * @returns {Object} Título y descripción generados
 */
function generateSampleContent(type) {
    const contentPool = SAMPLE_CONTENT[type] || SAMPLE_CONTENT.article;
    
    const randomTitle = contentPool.titles[Math.floor(Math.random() * contentPool.titles.length)];
    const randomDescription = contentPool.descriptions[Math.floor(Math.random() * contentPool.descriptions.length)];
    
    return {
        title: randomTitle,
        description: randomDescription
    };
}

/**
 * Genera una imagen placeholder para el preview
 * @param {string} domain - Dominio del sitio
 * @param {string} type - Tipo de contenido
 * @returns {string} URL de la imagen placeholder
 */
function generatePlaceholderImage(domain, type) {
    // Usar imágenes específicas por tipo cuando sea posible
    const imageTemplates = {
        video: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMzIwIiBoZWlnaHQ9IjE2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMzIwIiBoZWlnaHQ9IjE2MCIgZmlsbD0iIzAwMCIvPjxwb2x5Z29uIHBvaW50cz0iMTIwLDYwIDIwMCwxMDAgMTIwLDE0MCIgZmlsbD0iI2ZmZiIvPjwvc3ZnPg==',
        music: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMzIwIiBoZWlnaHQ9IjE2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMzIwIiBoZWlnaHQ9IjE2MCIgZmlsbD0iIzFFQ0Q5NyIvPjx0ZXh0IHg9IjE2MCIgeT0iODAiIGZvbnQtZmFtaWx5PSJBcmlhbCIgZm9udC1zaXplPSI0MCIgZmlsbD0iI2ZmZiIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZHk9IjAuM2VtIj7wn461PC90ZXh0Pjwvc3ZnPg==',
        code: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMzIwIiBoZWlnaHQ9IjE2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMzIwIiBoZWlnaHQ9IjE2MCIgZmlsbD0iIzI0MjkyZSIvPjx0ZXh0IHg9IjE2MCIgeT0iODAiIGZvbnQtZmFtaWx5PSJDb3VyaWVyIiBmb250LXNpemU9IjE0IiBmaWxsPSIjMGZkOTY2IiB0ZXh0LWFuY2hvcj0ibWlkZGxlIiBkeT0iMC4zZW0iPiZsdDsgY29kZSAmZ3Q7PC90ZXh0Pjwvc3ZnPg=='
    };
    
    return imageTemplates[type] || PREVIEW_CONFIG.defaultImage;
}

/**
 * Genera un ID único para el cache basado en la URL
 * @param {string} url - URL original
 * @returns {string} ID único
 */
function generateCacheId(url) {
    return btoa(url).replace(/[^a-zA-Z0-9]/g, '').substring(0, 16);
}

// =========================
// API PRINCIPAL
// =========================

/**
 * Genera un preview mock para una URL
 * @param {string} url - URL para generar preview
 * @param {Object} options - Opciones adicionales
 * @returns {Promise<Object>} Preview generado
 */
export async function generateLinkPreview(url, options = {}) {
    const {
        useCache = PREVIEW_CONFIG.enableCache,
        simulateDelay = PREVIEW_CONFIG.simulateDelay
    } = options;
    
    // Validar URL
    const parsedUrl = parseUrl(url);
    if (!parsedUrl) {
        throw new Error('URL inválida');
    }
    
    // Verificar cache
    const cacheId = generateCacheId(url);
    if (useCache && previewCache.has(cacheId)) {
        const cached = previewCache.get(cacheId);
        
        // Verificar si ha expirado
        if (Date.now() - cached.cachedAt < PREVIEW_CONFIG.cacheExpiration) {
            console.log('📋 Preview obtenido del cache:', url);
            return { ...cached };
        } else {
            // Remover del cache si ha expirado
            previewCache.delete(cacheId);
        }
    }
    
    // Simular delay de red
    if (simulateDelay && PREVIEW_CONFIG.delayMs > 0) {
        await new Promise(resolve => setTimeout(resolve, PREVIEW_CONFIG.delayMs));
    }
    
    // Obtener patrón del sitio
    const sitePattern = getSitePattern(parsedUrl.domain);
    
    // Generar contenido
    const content = generateSampleContent(sitePattern.type);
    
    // Construir preview
    const preview = {
        url: url,
        domain: parsedUrl.domain,
        title: `${sitePattern.titlePrefix} - ${content.title}`,
        description: content.description,
        image: generatePlaceholderImage(parsedUrl.domain, sitePattern.type),
        type: sitePattern.type,
        color: sitePattern.color,
        icon: sitePattern.icon,
        siteName: sitePattern.titlePrefix,
        cachedAt: Date.now(),
        cacheId: cacheId,
        
        // Metadatos adicionales
        metadata: {
            hostname: parsedUrl.hostname,
            pathname: parsedUrl.pathname,
            isSecure: parsedUrl.protocol === 'https:',
            generatedAt: new Date().toISOString()
        }
    };
    
    // Truncar texto si es muy largo
    if (preview.title.length > PREVIEW_CONFIG.maxTitleLength) {
        preview.title = preview.title.substring(0, PREVIEW_CONFIG.maxTitleLength - 3) + '...';
    }
    
    if (preview.description.length > PREVIEW_CONFIG.maxDescriptionLength) {
        preview.description = preview.description.substring(0, PREVIEW_CONFIG.maxDescriptionLength - 3) + '...';
    }
    
    // Guardar en cache
    if (useCache) {
        previewCache.set(cacheId, preview);
        
        // Actualizar cache persistente
        const currentPreviews = getStateSlice('linkPreviews') || new Map();
        currentPreviews.set(url, preview);
        
        updateState({
            'linkPreviews': currentPreviews
        });
        
        // Persistir cambios
        saveLinkPreviews(currentPreviews);
    }
    
    console.log('🔗 Preview generado:', {
        url: url,
        domain: parsedUrl.domain,
        type: sitePattern.type,
        cached: useCache
    });
    
    return preview;
}

/**
 * Detecta URLs en un texto y genera previews
 * @param {string} text - Texto a analizar
 * @param {Object} options - Opciones adicionales
 * @returns {Promise<Array>} Array de previews generados
 */
export async function detectAndPreviewLinks(text, options = {}) {
    const { maxPreviews = 3 } = options;
    
    // Regex para detectar URLs
    const urlRegex = /https?:\/\/(www\.)?[-a-zA-Z0-9@:%._\+~#=]{1,256}\.[a-zA-Z0-9()]{1,6}\b([-a-zA-Z0-9()@:%_\+.~#?&//=]*)/gi;
    
    const urls = text.match(urlRegex) || [];
    const uniqueUrls = [...new Set(urls)].slice(0, maxPreviews);
    
    if (uniqueUrls.length === 0) {
        return [];
    }
    
    console.log(`🔍 Detectadas ${uniqueUrls.length} URLs únicas en el texto`);
    
    // Generar previews para cada URL
    const previews = [];
    for (const url of uniqueUrls) {
        try {
            const preview = await generateLinkPreview(url, options);
            previews.push(preview);
        } catch (error) {
            console.warn('Error generando preview para URL:', url, error);
        }
    }
    
    return previews;
}

/**
 * Obtiene un preview desde el cache
 * @param {string} url - URL del preview
 * @returns {Object|null} Preview cacheado o null
 */
export function getCachedPreview(url) {
    const cacheId = generateCacheId(url);
    const cached = previewCache.get(cacheId);
    
    if (cached && Date.now() - cached.cachedAt < PREVIEW_CONFIG.cacheExpiration) {
        return { ...cached };
    }
    
    return null;
}

/**
 * Limpia el cache de previews
 * @param {boolean} expiredOnly - Solo limpiar previews expirados
 */
export function clearPreviewCache(expiredOnly = false) {
    if (!expiredOnly) {
        previewCache.clear();
        console.log('🧹 Cache de previews limpiado completamente');
        return;
    }
    
    const now = Date.now();
    let cleanedCount = 0;
    
    for (const [cacheId, preview] of previewCache) {
        if (now - preview.cachedAt >= PREVIEW_CONFIG.cacheExpiration) {
            previewCache.delete(cacheId);
            cleanedCount++;
        }
    }
    
    console.log(`🧹 ${cleanedCount} previews expirados limpiados del cache`);
}

/**
 * Obtiene estadísticas del cache de previews
 * @returns {Object} Estadísticas del cache
 */
export function getPreviewCacheStats() {
    const stats = {
        totalPreviews: previewCache.size,
        cacheSize: 0,
        typeDistribution: {},
        domainDistribution: {},
        oldestCache: null,
        newestCache: null,
        expiredCount: 0
    };
    
    const now = Date.now();
    let oldestTime = now;
    let newestTime = 0;
    
    for (const [_, preview] of previewCache) {
        stats.cacheSize += JSON.stringify(preview).length;
        
        // Distribución por tipo
        stats.typeDistribution[preview.type] = (stats.typeDistribution[preview.type] || 0) + 1;
        
        // Distribución por dominio
        stats.domainDistribution[preview.domain] = (stats.domainDistribution[preview.domain] || 0) + 1;
        
        // Fechas de cache
        if (preview.cachedAt < oldestTime) {
            oldestTime = preview.cachedAt;
            stats.oldestCache = new Date(oldestTime).toISOString();
        }
        
        if (preview.cachedAt > newestTime) {
            newestTime = preview.cachedAt;
            stats.newestCache = new Date(newestTime).toISOString();
        }
        
        // Conteo de expirados
        if (now - preview.cachedAt >= PREVIEW_CONFIG.cacheExpiration) {
            stats.expiredCount++;
        }
    }
    
    stats.cacheSizeFormatted = formatBytes(stats.cacheSize);
    
    return stats;
}

/**
 * Formatea bytes en formato legible
 */
function formatBytes(bytes) {
    if (bytes === 0) return '0 Bytes';
    
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

// =========================
// CONFIGURACIÓN Y UTILIDADES
// =========================

/**
 * Configura el generador de previews
 * @param {Object} options - Opciones de configuración
 */
export function configureLinkPreviews(options) {
    Object.assign(PREVIEW_CONFIG, options);
    console.log('🔧 Configuración de previews actualizada:', PREVIEW_CONFIG);
}

/**
 * Registra un patrón de sitio personalizado
 * @param {string} domain - Dominio del sitio
 * @param {Object} pattern - Configuración del patrón
 */
export function registerSitePattern(domain, pattern) {
    SITE_PATTERNS[domain] = {
        type: 'article',
        titlePrefix: domain,
        descriptionTemplate: `Contenido de ${domain}`,
        color: '#6c757d',
        icon: '🌐',
        ...pattern
    };
    
    console.log(`📝 Patrón registrado para ${domain}:`, SITE_PATTERNS[domain]);
}

/**
 * Inicializa el sistema de previews
 */
export function initLinkPreviews() {
    console.log('🔗 Inicializando generador de previews...');
    
    // Cargar cache persistente si existe
    const savedPreviews = getStateSlice('linkPreviews');
    if (savedPreviews && savedPreviews instanceof Map) {
        let loadedCount = 0;
        
        for (const [url, preview] of savedPreviews) {
            if (preview.cacheId) {
                previewCache.set(preview.cacheId, preview);
                loadedCount++;
            }
        }
        
        console.log(`📋 ${loadedCount} previews cargados desde cache persistente`);
    }
    
    // Configurar limpieza automática
    setInterval(() => {
        clearPreviewCache(true);
    }, 60 * 60 * 1000); // Cada hora
    
    console.log('✅ Generador de previews inicializado');
    console.log('Configuración:', PREVIEW_CONFIG);
    console.log('Patrones de sitios:', Object.keys(SITE_PATTERNS).length);
}

// Debug global
if (typeof window !== 'undefined') {
    window.__LINK_PREVIEW_DEBUG__ = {
        generate: generateLinkPreview,
        detect: detectAndPreviewLinks,
        cache: () => Array.from(previewCache.entries()),
        stats: getPreviewCacheStats,
        clear: clearPreviewCache,
        patterns: () => SITE_PATTERNS,
        config: () => PREVIEW_CONFIG
    };
}

console.log('Módulo link-preview.mock.js cargado correctamente');