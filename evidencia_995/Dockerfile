# ─── Fase 1: Imagen de desarrollo (sin build step — sirve archivos directamente)
FROM nginx:1.27-alpine

# Copiar todos los archivos del proyecto al directorio de Nginx
COPY . /usr/share/nginx/html

# Usar nuestra configuración de Nginx personalizada
COPY nginx.conf /etc/nginx/nginx.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
