FROM nginx:alpine

# Copiar el sitio estatico al directorio que sirve nginx
COPY . /usr/share/nginx/html

# nginx sirve en el puerto 80
EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
