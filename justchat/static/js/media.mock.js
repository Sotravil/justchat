/**
 * media.mock.js - Simulador de medios (imágenes, videos, archivos)
 * 
 * Proporciona URLs locales y data-URIs para miniaturas, imágenes y videos
 * de ejemplo. Simula la funcionalidad que tendría un sistema real de
 * gestión de medios sin requerir archivos externos.
 */

// Configuración del sistema de medios mock
const MEDIA_CONFIG = {
    enableThumbnails: true,
    thumbnailSize: { width: 200, height: 150 },
    maxFileSize: 50 * 1024 * 1024, // 50MB
    supportedImageFormats: ['jpg', 'jpeg', 'png', 'gif', 'webp'],
    supportedVideoFormats: ['mp4', 'webm', 'ogg'],
    supportedAudioFormats: ['mp3', 'wav', 'ogg', 'aac'],
    supportedDocumentFormats: ['pdf', 'doc', 'docx', 'txt', 'rtf'],
    generateDataUris: true,
    simulateProcessingDelay: true,
    processingDelayMs: 300
};

// Cache de medios generados
const mediaCache = new Map();

// Colores base para generar imágenes placeholder
const PLACEHOLDER_COLORS = [
    '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7',
    '#DDA0DD', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E9',
    '#F8C471', '#82E0AA', '#F1948A', '#85C1E9', '#D7DBDD'
];

// Tipos de medios y sus metadatos
const MEDIA_TYPES = {
    image: {
        icon: '🖼️',
        category: 'image',
        mimeTypes: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
        maxSize: 10 * 1024 * 1024, // 10MB
        extensions: ['jpg', 'jpeg', 'png', 'gif', 'webp']
    },
    video: {
        icon: '🎥',
        category: 'video',
        mimeTypes: ['video/mp4', 'video/webm', 'video/ogg'],
        maxSize: 100 * 1024 * 1024, // 100MB
        extensions: ['mp4', 'webm', 'ogg']
    },
    audio: {
        icon: '🎵',
        category: 'audio',
        mimeTypes: ['audio/mp3', 'audio/wav', 'audio/ogg', 'audio/aac'],
        maxSize: 20 * 1024 * 1024, // 20MB
        extensions: ['mp3', 'wav', 'ogg', 'aac']
    },
    document: {
        icon: '📄',
        category: 'document',
        mimeTypes: ['application/pdf', 'application/msword', 'text/plain'],
        maxSize: 25 * 1024 * 1024, // 25MB
        extensions: ['pdf', 'doc', 'docx', 'txt', 'rtf']
    },
    archive: {
        icon: '📦',
        category: 'archive',
        mimeTypes: ['application/zip', 'application/x-rar'],
        maxSize: 50 * 1024 * 1024, // 50MB
        extensions: ['zip', 'rar', '7z']
    }
};

// Ejemplos de nombres de archivo realistas
const SAMPLE_FILENAMES = {
    image: [
        'vacation_photo_2024.jpg',
        'profile_picture.png',
        'screenshot_app.png',
        'meme_collection.gif',
        'product_photo.webp',
        'family_reunion.jpeg',
        'sunset_beach.jpg'
    ],
    video: [
        'tutorial_complete.mp4',
        'funny_cat_video.webm',
        'presentation_demo.mp4',
        'vacation_highlights.mov',
        'workout_routine.mp4',
        'cooking_recipe.webm'
    ],
    audio: [
        'voice_message.wav',
        'podcast_episode.mp3',
        'song_demo.aac',
        'meeting_recording.wav',
        'guitar_practice.mp3'
    ],
    document: [
        'project_report.pdf',
        'meeting_notes.docx',
        'contract_draft.pdf',
        'readme_file.txt',
        'invoice_march.pdf',
        'presentation.pptx'
    ],
    archive: [
        'project_backup.zip',
        'photo_collection.rar',
        'source_code.zip',
        'documents_archive.7z'
    ]
};

// =========================
// GENERADORES DE PLACEHOLDERS
// =========================

/**
 * Genera una imagen placeholder como data URI
 * @param {number} width - Ancho de la imagen
 * @param {number} height - Alto de la imagen
 * @param {string} text - Texto a mostrar
 * @param {string} bgColor - Color de fondo
 * @param {string} textColor - Color del texto
 * @returns {string} Data URI de la imagen
 */
function generatePlaceholderImage(width = 300, height = 200, text = 'Image', bgColor = '#cccccc', textColor = '#333333') {
    const svg = `
        <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
            <rect width="${width}" height="${height}" fill="${bgColor}"/>
            <text x="${width/2}" y="${height/2}" font-family="Arial, sans-serif" 
                  font-size="${Math.min(width, height) * 0.1}" fill="${textColor}" 
                  text-anchor="middle" dy="0.3em">${text}</text>
        </svg>
    `;
    
    return `data:image/svg+xml;base64,${btoa(svg)}`;
}

/**
 * Genera un thumbnail de video como data URI
 * @param {number} width - Ancho del thumbnail
 * @param {number} height - Alto del thumbnail
 * @param {string} duration - Duración del video
 * @returns {string} Data URI del thumbnail
 */
function generateVideoThumbnail(width = 320, height = 180, duration = '2:34') {
    const bgColor = PLACEHOLDER_COLORS[Math.floor(Math.random() * PLACEHOLDER_COLORS.length)];
    
    const svg = `
        <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
            <rect width="${width}" height="${height}" fill="${bgColor}"/>
            <!-- Play button -->
            <circle cx="${width/2}" cy="${height/2}" r="30" fill="rgba(0,0,0,0.7)"/>
            <polygon points="${width/2-10},${height/2-15} ${width/2-10},${height/2+15} ${width/2+15},${height/2}" fill="white"/>
            <!-- Duration badge -->
            <rect x="${width-60}" y="${height-25}" width="55" height="20" rx="3" fill="rgba(0,0,0,0.8)"/>
            <text x="${width-32}" y="${height-12}" font-family="Arial, sans-serif" 
                  font-size="12" fill="white" text-anchor="middle">${duration}</text>
        </svg>
    `;
    
    return `data:image/svg+xml;base64,${btoa(svg)}`;
}

/**
 * Genera un icono de archivo como data URI
 * @param {string} type - Tipo de archivo
 * @param {string} extension - Extensión del archivo
 * @returns {string} Data URI del icono
 */
function generateFileIcon(type, extension) {
    const typeConfig = MEDIA_TYPES[type] || MEDIA_TYPES.document;
    const color = PLACEHOLDER_COLORS[Math.floor(Math.random() * PLACEHOLDER_COLORS.length)];
    
    const svg = `
        <svg width="64" height="80" xmlns="http://www.w3.org/2000/svg">
            <!-- File shape -->
            <path d="M10,0 L45,0 L54,9 L54,80 L10,80 Z" fill="${color}" stroke="#333" stroke-width="1"/>
            <path d="L45,0 L54,9 L45,9 Z" fill="rgba(255,255,255,0.3)"/>
            <!-- File icon -->
            <text x="32" y="35" font-size="20" text-anchor="middle">${typeConfig.icon}</text>
            <!-- Extension -->
            <text x="32" y="55" font-family="Arial, sans-serif" font-size="10" 
                  text-anchor="middle" fill="white" font-weight="bold">${extension.toUpperCase()}</text>
        </svg>
    `;
    
    return `data:image/svg+xml;base64,${btoa(svg)}`;
}

// =========================
// FUNCIONES DE DETECCIÓN DE TIPO
// =========================

/**
 * Detecta el tipo de medio basado en la extensión o MIME type
 * @param {string} filename - Nombre del archivo
 * @param {string} mimeType - Tipo MIME del archivo
 * @returns {string} Tipo de medio detectado
 */
function detectMediaType(filename, mimeType = '') {
    // Detectar por MIME type primero
    if (mimeType) {
        for (const [type, config] of Object.entries(MEDIA_TYPES)) {
            if (config.mimeTypes.some(mime => mimeType.includes(mime))) {
                return type;
            }
        }
    }
    
    // Detectar por extensión
    const extension = getFileExtension(filename).toLowerCase();
    
    for (const [type, config] of Object.entries(MEDIA_TYPES)) {
        if (config.extensions.includes(extension)) {
            return type;
        }
    }
    
    return 'document'; // Default
}

/**
 * Obtiene la extensión de un archivo
 * @param {string} filename - Nombre del archivo
 * @returns {string} Extensión del archivo
 */
function getFileExtension(filename) {
    return filename.split('.').pop() || '';
}

/**
 * Genera un tamaño de archivo aleatorio pero realista
 * @param {string} type - Tipo de archivo
 * @returns {number} Tamaño en bytes
 */
function generateRealisticFileSize(type) {
    const typeConfig = MEDIA_TYPES[type];
    const maxSize = typeConfig?.maxSize || 5 * 1024 * 1024;
    
    // Generar tamaño basado en distribución realista
    const sizeRanges = {
        image: [50 * 1024, 5 * 1024 * 1024], // 50KB - 5MB
        video: [1 * 1024 * 1024, 50 * 1024 * 1024], // 1MB - 50MB
        audio: [1 * 1024 * 1024, 10 * 1024 * 1024], // 1MB - 10MB
        document: [10 * 1024, 2 * 1024 * 1024], // 10KB - 2MB
        archive: [100 * 1024, 20 * 1024 * 1024] // 100KB - 20MB
    };
    
    const [minSize, maxSizeForType] = sizeRanges[type] || sizeRanges.document;
    return Math.floor(Math.random() * (maxSizeForType - minSize)) + minSize;
}

// =========================
// API PRINCIPAL
// =========================

/**
 * Simula la subida de un archivo y genera metadatos
 * @param {Object} fileData - Información del archivo
 * @returns {Promise<Object>} Metadatos del archivo procesado
 */
export async function processMediaFile(fileData) {
    const {
        filename = 'archivo.txt',
        mimeType = 'text/plain',
        size = null,
        data = null
    } = fileData;
    
    // Simular delay de procesamiento
    if (MEDIA_CONFIG.simulateProcessingDelay && MEDIA_CONFIG.processingDelayMs > 0) {
        await new Promise(resolve => setTimeout(resolve, MEDIA_CONFIG.processingDelayMs));
    }
    
    // Detectar tipo de medio
    const type = detectMediaType(filename, mimeType);
    const extension = getFileExtension(filename);
    
    // Generar metadatos
    const processedFile = {
        id: `file_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        filename,
        originalFilename: filename,
        type,
        mimeType: mimeType || `application/octet-stream`,
        extension,
        size: size || generateRealisticFileSize(type),
        processedAt: new Date().toISOString(),
        
        // URLs mockeadas
        url: generateMockUrl(filename),
        thumbnailUrl: null,
        previewUrl: null,
        downloadUrl: null,
        
        // Metadatos específicos del tipo
        metadata: generateTypeSpecificMetadata(type, filename)
    };
    
    // Generar thumbnail si es aplicable
    if (shouldGenerateThumbnail(type)) {
        processedFile.thumbnailUrl = await generateThumbnailForFile(processedFile);
    }
    
    // Generar preview URL si es aplicable
    if (shouldGeneratePreview(type)) {
        processedFile.previewUrl = generatePreviewUrl(processedFile);
    }
    
    // Simular URL de descarga
    processedFile.downloadUrl = generateDownloadUrl(processedFile);
    
    // Validar tamaño
    const typeConfig = MEDIA_TYPES[type];
    if (typeConfig && processedFile.size > typeConfig.maxSize) {
        throw new Error(`Archivo demasiado grande. Máximo permitido: ${formatFileSize(typeConfig.maxSize)}`);
    }
    
    // Cachear resultado
    mediaCache.set(processedFile.id, processedFile);
    
    console.log('📁 Archivo procesado:', {
        filename: processedFile.filename,
        type: processedFile.type,
        size: formatFileSize(processedFile.size)
    });
    
    return processedFile;
}

/**
 * Genera metadatos específicos según el tipo de archivo
 * @param {string} type - Tipo de archivo
 * @param {string} filename - Nombre del archivo
 * @returns {Object} Metadatos específicos
 */
function generateTypeSpecificMetadata(type, filename) {
    const baseMetadata = {
        hasPreview: shouldGeneratePreview(type),
        hasThumbnail: shouldGenerateThumbnail(type),
        isViewable: ['image', 'video', 'audio', 'document'].includes(type),
        isDownloadable: true
    };
    
    switch (type) {
        case 'image':
            return {
                ...baseMetadata,
                dimensions: {
                    width: Math.floor(Math.random() * 2000) + 800,
                    height: Math.floor(Math.random() * 1500) + 600
                },
                format: getFileExtension(filename).toUpperCase(),
                colorSpace: 'RGB',
                hasExif: Math.random() > 0.5
            };
            
        case 'video':
            const duration = Math.floor(Math.random() * 600) + 30; // 30s - 10min
            return {
                ...baseMetadata,
                duration,
                durationFormatted: formatDuration(duration),
                dimensions: {
                    width: [1920, 1280, 720, 480][Math.floor(Math.random() * 4)],
                    height: [1080, 720, 480, 360][Math.floor(Math.random() * 4)]
                },
                framerate: [24, 30, 60][Math.floor(Math.random() * 3)],
                bitrate: Math.floor(Math.random() * 5000) + 1000,
                codec: ['H.264', 'VP9', 'AV1'][Math.floor(Math.random() * 3)]
            };
            
        case 'audio':
            const audioDuration = Math.floor(Math.random() * 300) + 60; // 1-5 min
            return {
                ...baseMetadata,
                duration: audioDuration,
                durationFormatted: formatDuration(audioDuration),
                bitrate: [128, 192, 256, 320][Math.floor(Math.random() * 4)],
                sampleRate: [44100, 48000][Math.floor(Math.random() * 2)],
                channels: Math.random() > 0.3 ? 2 : 1, // Mostly stereo
                codec: ['MP3', 'AAC', 'OGG'][Math.floor(Math.random() * 3)]
            };
            
        case 'document':
            return {
                ...baseMetadata,
                pages: Math.floor(Math.random() * 50) + 1,
                wordCount: Math.floor(Math.random() * 5000) + 100,
                hasText: true,
                isSearchable: Math.random() > 0.2,
                version: '1.0'
            };
            
        default:
            return baseMetadata;
    }
}

/**
 * Determina si debe generar thumbnail para un tipo de archivo
 * @param {string} type - Tipo de archivo
 * @returns {boolean} Si debe generar thumbnail
 */
function shouldGenerateThumbnail(type) {
    return MEDIA_CONFIG.enableThumbnails && ['image', 'video', 'document'].includes(type);
}

/**
 * Determina si debe generar preview para un tipo de archivo
 * @param {string} type - Tipo de archivo
 * @returns {boolean} Si debe generar preview
 */
function shouldGeneratePreview(type) {
    return ['image', 'video', 'audio', 'document'].includes(type);
}

/**
 * Genera thumbnail para un archivo
 * @param {Object} file - Objeto de archivo
 * @returns {Promise<string>} URL del thumbnail
 */
async function generateThumbnailForFile(file) {
    const { width, height } = MEDIA_CONFIG.thumbnailSize;
    
    switch (file.type) {
        case 'image':
            const bgColor = PLACEHOLDER_COLORS[Math.floor(Math.random() * PLACEHOLDER_COLORS.length)];
            return generatePlaceholderImage(width, height, '🖼️', bgColor, 'white');
            
        case 'video':
            const duration = file.metadata.durationFormatted || '2:34';
            return generateVideoThumbnail(width, height, duration);
            
        case 'document':
            return generateFileIcon(file.type, file.extension);
            
        default:
            return generateFileIcon(file.type, file.extension);
    }
}

/**
 * Genera URLs mockeadas para archivos
 */
function generateMockUrl(filename) {
    const cleanFilename = encodeURIComponent(filename);
    return `./mock-media/${cleanFilename}`;
}

function generatePreviewUrl(file) {
    return `./mock-media/preview/${file.id}`;
}

function generateDownloadUrl(file) {
    return `./mock-media/download/${file.id}/${encodeURIComponent(file.filename)}`;
}

// =========================
// GENERADORES DE CONTENIDO ALEATORIO
// =========================

/**
 * Genera un archivo de ejemplo aleatorio
 * @param {string} type - Tipo de archivo a generar
 * @returns {Promise<Object>} Archivo generado
 */
export async function generateRandomMediaFile(type = null) {
    // Seleccionar tipo aleatorio si no se especifica
    if (!type) {
        const types = Object.keys(MEDIA_TYPES);
        type = types[Math.floor(Math.random() * types.length)];
    }
    
    if (!MEDIA_TYPES[type]) {
        throw new Error(`Tipo de archivo no soportado: ${type}`);
    }
    
    // Seleccionar nombre de archivo aleatorio
    const filenames = SAMPLE_FILENAMES[type] || ['archivo.txt'];
    const filename = filenames[Math.floor(Math.random() * filenames.length)];
    
    // Generar archivo
    return await processMediaFile({
        filename,
        mimeType: MEDIA_TYPES[type].mimeTypes[0],
        size: generateRealisticFileSize(type)
    });
}

/**
 * Genera múltiples archivos de ejemplo
 * @param {number} count - Número de archivos a generar
 * @param {string} type - Tipo específico o null para aleatorio
 * @returns {Promise<Array>} Array de archivos generados
 */
export async function generateMultipleMediaFiles(count = 5, type = null) {
    const files = [];
    
    for (let i = 0; i < count; i++) {
        try {
            const file = await generateRandomMediaFile(type);
            files.push(file);
        } catch (error) {
            console.warn(`Error generando archivo ${i + 1}:`, error);
        }
    }
    
    return files;
}

// =========================
// UTILIDADES DE FORMATO
// =========================

/**
 * Formatea el tamaño de archivo en formato legible
 * @param {number} bytes - Tamaño en bytes
 * @returns {string} Tamaño formateado
 */
export function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

/**
 * Formatea duración en formato MM:SS o HH:MM:SS
 * @param {number} seconds - Duración en segundos
 * @returns {string} Duración formateada
 */
export function formatDuration(seconds) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainingSeconds = seconds % 60;
    
    if (hours > 0) {
        return `${hours}:${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`;
    } else {
        return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
    }
}

/**
 * Valida si un archivo es soportado
 * @param {string} filename - Nombre del archivo
 * @param {string} mimeType - Tipo MIME
 * @returns {Object} Resultado de validación
 */
export function validateMediaFile(filename, mimeType = '') {
    const type = detectMediaType(filename, mimeType);
    const typeConfig = MEDIA_TYPES[type];
    const extension = getFileExtension(filename).toLowerCase();
    
    const result = {
        isValid: true,
        type,
        extension,
        errors: [],
        warnings: []
    };
    
    // Validar extensión
    if (!typeConfig.extensions.includes(extension)) {
        result.errors.push(`Extensión .${extension} no soportada para archivos de tipo ${type}`);
        result.isValid = false;
    }
    
    // Validar MIME type si se proporciona
    if (mimeType && !typeConfig.mimeTypes.some(mime => mimeType.includes(mime))) {
        result.warnings.push(`Tipo MIME ${mimeType} no coincide con el tipo detectado ${type}`);
    }
    
    return result;
}

// =========================
// GESTIÓN DE CACHE
// =========================

/**
 * Obtiene un archivo desde el cache
 * @param {string} fileId - ID del archivo
 * @returns {Object|null} Archivo cacheado o null
 */
export function getCachedMediaFile(fileId) {
    return mediaCache.get(fileId) || null;
}

/**
 * Limpia archivos del cache
 * @param {Array} fileIds - IDs de archivos a limpiar, o null para limpiar todo
 */
export function clearMediaCache(fileIds = null) {
    if (!fileIds) {
        mediaCache.clear();
        console.log('🧹 Cache de medios limpiado completamente');
    } else {
        let cleanedCount = 0;
        fileIds.forEach(fileId => {
            if (mediaCache.delete(fileId)) {
                cleanedCount++;
            }
        });
        console.log(`🧹 ${cleanedCount} archivos limpiados del cache`);
    }
}

/**
 * Obtiene estadísticas del cache de medios
 * @returns {Object} Estadísticas del cache
 */
export function getMediaCacheStats() {
    const stats = {
        totalFiles: mediaCache.size,
        typeDistribution: {},
        totalSize: 0,
        averageSize: 0
    };
    
    for (const [_, file] of mediaCache) {
        stats.typeDistribution[file.type] = (stats.typeDistribution[file.type] || 0) + 1;
        stats.totalSize += file.size;
    }
    
    stats.averageSize = stats.totalFiles > 0 ? stats.totalSize / stats.totalFiles : 0;
    stats.totalSizeFormatted = formatFileSize(stats.totalSize);
    stats.averageSizeFormatted = formatFileSize(stats.averageSize);
    
    return stats;
}

// =========================
// CONFIGURACIÓN
// =========================

/**
 * Configura el sistema de medios mock
 * @param {Object} options - Opciones de configuración
 */
export function configureMediaMock(options) {
    Object.assign(MEDIA_CONFIG, options);
    console.log('🔧 Configuración de medios actualizada:', MEDIA_CONFIG);
}

/**
 * Registra un nuevo tipo de archivo
 * @param {string} typeName - Nombre del tipo
 * @param {Object} typeConfig - Configuración del tipo
 */
export function registerMediaType(typeName, typeConfig) {
    MEDIA_TYPES[typeName] = {
        icon: '📎',
        category: typeName,
        mimeTypes: [],
        maxSize: 10 * 1024 * 1024,
        extensions: [],
        ...typeConfig
    };
    
    console.log(`📝 Tipo de archivo registrado: ${typeName}`, MEDIA_TYPES[typeName]);
}

// =========================
// INICIALIZACIÓN
// =========================

/**
 * Inicializa el sistema de medios mock
 */
export function initMediaMock() {
    console.log('📁 Inicializando sistema de medios mock...');
    
    console.log('✅ Sistema de medios inicializado');
    console.log('Configuración:', MEDIA_CONFIG);
    console.log('Tipos soportados:', Object.keys(MEDIA_TYPES));
    
    // Generar algunos archivos de ejemplo para testing
    setTimeout(async () => {
        try {
            const sampleFiles = await generateMultipleMediaFiles(3);
            console.log('📁 Archivos de ejemplo generados:', sampleFiles.length);
        } catch (error) {
            console.warn('Error generando archivos de ejemplo:', error);
        }
    }, 1000);
}

// Debug global
if (typeof window !== 'undefined') {
    window.__MEDIA_DEBUG__ = {
        process: processMediaFile,
        generateRandom: generateRandomMediaFile,
        validate: validateMediaFile,
        cache: () => Array.from(mediaCache.entries()),
        stats: getMediaCacheStats,
        clear: clearMediaCache,
        types: () => MEDIA_TYPES,
        config: () => MEDIA_CONFIG
    };
}

console.log('Módulo media.mock.js cargado correctamente');