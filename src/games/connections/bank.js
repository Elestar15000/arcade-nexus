import { Nexus } from '../../core/namespace.js';
/* ============================================================
   NEXUS ARCADE · games/connections/bank.js
   Colecciones de Conexiones. Cada línea:
     familias | nombre | palabras (7 o más) | palabras vetadas | regla
   · Dos colecciones que comparten familia nunca salen juntas.
   · Tampoco si una palabra de una está en la otra, sea jugable o
     vetada. Las vetadas son las que también encajarían en el tema
     («Mercurio» en los elementos químicos): no se juegan, sólo
     evitan partidas con dos respuestas buenas.
   · Regla (juegos de palabras): letras que no puede contener ninguna
     otra carta de la partida, o «=» si no puede haber más palíndromos.
   Niveles: F fácil · M medio · D difícil (el diario sólo usa F y M).
   ============================================================ */
(function () {
    'use strict';
    const RAW = {
        F: `
huerta|Frutas|Manzana,Pera,Plátano,Uva,Melón,Sandía,Cereza,Fresa,Piña,Ciruela|Naranja,Lima,Limón,Mango,Granada,Kiwi,Mora,Higo
huerta,cocina|Verduras|Lechuga,Zanahoria,Pepino,Cebolla,Pimiento,Berenjena,Calabacín,Espinaca,Brócoli,Tomate|Calabaza,Puerro,Nabo
color,joya|Colores|Rojo,Azul,Verde,Amarillo,Negro,Blanco,Gris,Morado,Marrón|Rosa,Naranja,Violeta,Dorado,Turquesa,Granate,Burdeos,Lila,Plata,Oro,Salmón,Coral,Mostaza,Tinto
tiempo|Meses del año|Enero,Febrero,Marzo,Abril,Mayo,Junio,Julio,Agosto,Septiembre,Octubre
tiempo|Días de la semana|Lunes,Martes,Miércoles,Jueves,Viernes,Sábado,Domingo|Marte
musica|Instrumentos|Guitarra,Violín,Piano,Flauta,Trompeta,Tambor,Arpa,Saxofón,Acordeón|Batería,Bajo,Triángulo,Órgano,Platillo
cuerpo|Partes del cuerpo|Brazo,Pierna,Codo,Rodilla,Hombro,Cuello,Tobillo,Cadera,Espalda|Mano,Pie,Dedo,Muñeca,Planta,Palma,Gemelo,Pecho,Boca,Nariz,Ojo,Oreja,Lengua
cuerpo,cara|Partes de la cara|Nariz,Boca,Ojo,Oreja,Frente,Mejilla,Barbilla,Ceja,Pestaña|Labio,Mentón
espacio,mito|Planetas|Mercurio,Venus,Tierra,Marte,Júpiter,Saturno,Urano,Neptuno
deporte|Deportes|Fútbol,Baloncesto,Tenis,Natación,Ciclismo,Atletismo,Voleibol,Balonmano,Golf,Rugby|Esgrima,Boxeo,Judo,Vela,Remo,Hípica
animal|De granja|Vaca,Cerdo,Gallina,Oveja,Cabra,Caballo,Burro,Conejo,Pavo|Pato,Toro,Gallo
animal|Animales salvajes|León,Tigre,Elefante,Jirafa,Mono,Cebra,Hipopótamo,Rinoceronte,Leopardo|Gorila,Pantera
animal|Animales del mar|Tiburón,Delfín,Ballena,Pulpo,Medusa,Cangrejo,Foca,Calamar,Atún|Estrella,Caballito,Erizo,Sardina,Raya,Lapa
animal|Aves|Águila,Gorrión,Paloma,Cigüeña,Búho,Loro,Gaviota,Canario,Cuervo|Halcón,Pato,Grulla,Milano,Cóndor
animal|Insectos|Hormiga,Abeja,Mosca,Mariposa,Escarabajo,Grillo,Mosquito,Avispa,Cucaracha|Mariquita,Polilla
hogar|Muebles|Mesa,Silla,Sofá,Armario,Cama,Estantería,Cómoda,Taburete,Sillón|Mesilla,Escritorio,Butaca,Banco
hogar|Partes de una casa|Cocina,Salón,Dormitorio,Pasillo,Terraza,Garaje,Baño,Sótano,Desván|Balcón,Trastero,Techo,Patio
hogar,electro|Aparatos eléctricos|Lavadora,Nevera,Microondas,Horno,Aspiradora,Lavavajillas,Tostadora,Batidora,Secadora|Plancha,Congelador,Cafetera,Ventilador
hogar,higiene|En el baño|Champú,Jabón,Peine,Cepillo,Esponja,Bañera,Lavabo,Dentífrico,Colonia|Toalla,Espejo,Ducha,Grifo
ropa|Prendas de ropa|Camisa,Pantalón,Falda,Jersey,Abrigo,Chaqueta,Vestido,Camiseta,Sudadera|Traje,Polo,Bufanda,Top
ropa,calzado|Calzado|Zapato,Bota,Sandalia,Zapatilla,Chancla,Zueco,Mocasín,Alpargata,Botín|Tacón,Patín
ropa,accesorio|Complementos|Cinturón,Corbata,Bufanda,Guantes,Sombrero,Gorra,Gafas,Bolso,Pañuelo|Reloj,Pulsera,Paraguas
geoeuropa,pais|Países de Europa|Francia,Italia,Alemania,Portugal,Grecia,Suecia,Noruega,Polonia,Bélgica,Irlanda|Turquía,Granada
geoamerica,pais|Países de América|México,Argentina,Perú,Chile,Colombia,Cuba,Brasil,Canadá,Venezuela,Uruguay|Panamá
geoespana|Ciudades de España|Madrid,Barcelona,Sevilla,Zaragoza,Bilbao,Salamanca,Toledo,Alicante,Murcia|Valencia,Granada,Córdoba,Santiago,León,Mérida,Cartagena,Guadalajara
trabajo|Profesiones|Bombero,Panadero,Carpintero,Abogado,Peluquero,Cocinero,Camarero,Fontanero,Albañil|Pastor,Zapatero,Herrero,Médico,Profesor,Conductor
trabajo,salud|En el hospital|Médico,Enfermera,Camilla,Quirófano,Vacuna,Bisturí,Jeringuilla,Ambulancia,Paciente|Bata,Urgencias
transporte|Medios de transporte|Coche,Autobús,Tren,Avión,Barco,Moto,Bicicleta,Tranvía,Helicóptero|Metro,Globo,Patinete,Taxi,Camión,Furgoneta,Barca
cocina|Utensilios de cocina|Sartén,Olla,Cuchara,Tenedor,Cuchillo,Espátula,Cazo,Colador,Cucharón|Batidora,Rallador,Plato,Vaso
escuela|Material escolar|Lápiz,Goma,Regla,Cuaderno,Estuche,Mochila,Rotulador,Sacapuntas,Pegamento|Compás,Pizarra,Tijeras,Carpeta,Boli
escuela|Asignaturas|Matemáticas,Lengua,Historia,Geografía,Biología,Física,Química,Filosofía,Inglés|Música,Dibujo,Plástica
clima|El tiempo|Lluvia,Nieve,Granizo,Niebla,Tormenta,Viento,Trueno,Escarcha,Huracán|Sol,Nube,Helada,Rayo,Relámpago
dulce|Postres y dulces|Flan,Natillas,Tarta,Helado,Bizcocho,Tiramisú,Cuajada,Mousse,Brownie|Merengue,Churro,Rosquilla
bebida|Bebidas|Agua,Zumo,Café,Leche,Cerveza,Vino,Refresco,Batido,Infusión|Té,Horchata,Sidra
comida|Comida rápida|Pizza,Hamburguesa,Kebab,Nuggets,Patatas,Perrito,Taco,Burrito,Nachos|Sándwich,Bocadillo
comida|Platos españoles|Paella,Tortilla,Gazpacho,Cocido,Fabada,Croquetas,Salmorejo,Pisto,Migas|Callos,Churros
familia|La familia|Madre,Padre,Hermano,Abuela,Tío,Primo,Sobrino,Nieto,Suegra|Gemelo,Cuñado,Hijo
jardin,botanica|Flores|Margarita,Clavel,Tulipán,Girasol,Orquídea,Amapola,Lirio,Geranio,Hortensia|Rosa,Violeta,Dalia,Azucena,Jazmín,Petunia,Lavanda
jardin,botanica|Árboles|Pino,Roble,Olivo,Chopo,Encina,Abeto,Palmera,Sauce,Ciprés|Castaño,Nogal,Álamo,Haya,Arce,Cerezo,Tilo
juguete|Juguetes|Peonza,Muñeca,Cometa,Canicas,Comba,Peluche,Sonajero,Yoyó,Tobogán|Pelota,Globo,Puzle,Columpio
playa|Un día de playa|Sombrilla,Toalla,Bañador,Arena,Ola,Cubo,Pala,Flotador,Rastrillo|Crema,Concha,Chancla,Gafas,Barca
forma|Figuras geométricas|Círculo,Cuadrado,Triángulo,Rectángulo,Rombo,Pentágono,Hexágono,Óvalo,Trapecio|Cubo,Esfera,Cono,Pirámide
emocion|Emociones|Alegría,Tristeza,Miedo,Ira,Asco,Sorpresa,Vergüenza,Celos,Envidia|Amor,Calma,Furia
navidad|Navidad|Turrón,Belén,Villancico,Polvorón,Uvas,Reyes,Zambomba,Aguinaldo,Mazapán|Árbol,Estrella,Bola,Regalo,Muérdago,Trineo
cumple,dulce|Cumpleaños|Globos,Velas,Regalos,Confeti,Piñata,Invitados,Guirnalda,Canción,Serpentina|Tarta,Fiesta
cole,letras|Cosas que se leen|Libro,Revista,Periódico,Cómic,Cuento,Novela,Carta,Folleto,Poema|Diario,Manual,Menú,Cartel
tecno|El ordenador|Teclado,Pantalla,Ratón,Altavoz,Procesador,Impresora,Cámara,Micrófono,Cable|Memoria,Disco,Placa,Monitor
tecno,redes|Apps del móvil|WhatsApp,Instagram,YouTube,TikTok,Spotify,Telegram,Netflix,Facebook,Twitch
coche|Partes de un coche|Volante,Rueda,Freno,Maletero,Motor,Faro,Parabrisas,Matrícula,Claxon|Puerta,Capó,Espejo,Embrague,Batería,Asiento
bosque|De acampada|Tienda,Saco,Hoguera,Linterna,Brújula,Cantimplora,Esterilla,Mosquitera,Prismáticos|Mochila,Botas,Mapa
herramienta|Herramientas|Martillo,Destornillador,Sierra,Alicates,Taladro,Serrucho,Tornillo,Clavo,Tuerca|Lima,Llave,Metro,Nivel,Gato,Pala
cuento,disney,fantasia|Cuentos infantiles|Cenicienta,Pinocho,Caperucita,Blancanieves,Rapunzel,Pulgarcito,Aladino,Gretel,Peter Pan
circo,trabajo|El circo|Payaso,Trapecista,Malabarista,Mago,Carpa,Domador,Equilibrista,Pista,Acróbata|León,Trapecio
fantasia|Seres fantásticos|Hada,Dragón,Unicornio,Sirena,Duende,Gigante,Ogro,Elfo,Troll|Bruja,Vampiro,Fénix,Centauro
miedo,fantasia|Halloween|Bruja,Fantasma,Vampiro,Calabaza,Zombi,Momia,Esqueleto,Telaraña,Murciélago|Calavera,Disfraz,Ataúd
ciudad|Lugares de la ciudad|Parque,Museo,Hospital,Biblioteca,Farmacia,Cine,Mercado,Estación,Ayuntamiento|Teatro,Banco,Plaza,Iglesia,Estadio
tienda|Tiendas|Panadería,Frutería,Pescadería,Librería,Zapatería,Joyería,Floristería,Carnicería,Papelería|Farmacia,Ferretería,Quiosco
bebe,juguete|Cosas de bebés|Chupete,Biberón,Pañal,Cuna,Babero,Carrito,Papilla,Nana,Trona|Sonajero,Peluche
cama,hogar|La hora de dormir|Almohada,Manta,Sábana,Colchón,Pijama,Edredón,Despertador,Antifaz,Sueño|Nana,Cojín
limpieza,hogar|Limpiar la casa|Fregona,Escoba,Lejía,Estropajo,Recogedor,Bayeta,Plumero,Detergente,Basura|Cubo,Aspiradora,Jabón,Esponja
desayuno,comida,bebida,dulce,huerta|El desayuno|Tostada,Cereales,Mermelada,Mantequilla,Galletas,Cruasán,Miel,Magdalena,Yogur|Leche,Café,Zumo,Churros
nieve,clima,deporte|Un día en la nieve|Esquí,Trineo,Muñeco,Telesilla,Snowboard,Anorak,Pistas,Refugio,Avalancha|Guantes,Botas,Gorro,Copo
aeropuerto|En el aeropuerto|Maleta,Pasaporte,Azafata,Piloto,Embarque,Facturación,Equipaje,Retraso,Terminal|Avión,Pista,Torre
futbol,deporte|Un partido de fútbol|Portero,Árbitro,Penalti,Córner,Gol,Tarjeta,Balón,Delantero,Prórroga|Falta,Banquillo,Campo,Defensa
cumbre,armas|El castillo|Foso,Torre,Rey,Princesa,Caballero,Mazmorra,Trono,Escudo,Muralla|Espada,Almena,Reina,Dragón,Corona
pirata,mar,armas|Los piratas|Tesoro,Parche,Garfio,Loro,Timón,Calavera,Isla,Cofre,Abordaje|Barco,Mapa,Ancla,Bandera,Espada
peli|En el cine|Palomitas,Butaca,Taquilla,Estreno,Tráiler,Cartelera,Director,Proyector,Entrada|Pantalla,Actor,Guion
`,
        M: `
geoeuropa,capital|Capitales de Europa|París,Roma,Lisboa,Berlín,Viena,Atenas,Dublín,Praga,Varsovia,Budapest|Madrid,Londres
geoamerica,capital|Capitales de América|Quito,Bogotá,Caracas,Montevideo,Asunción,Managua,Washington,La Habana,Ottawa|Lima,Santiago,Panamá,San José
geoasia,pais|Países de Asia|China,Japón,India,Tailandia,Vietnam,Corea,Nepal,Indonesia,Mongolia,Pakistán
geoafrica,pais|Países de África|Marruecos,Egipto,Kenia,Nigeria,Senegal,Argelia,Etiopía,Ghana,Angola,Túnez|Mali,Chad
geoespana|Ríos de España|Ebro,Tajo,Duero,Guadalquivir,Guadiana,Miño,Júcar,Tormes,Pisuerga|Segura,Turia,Sil
geoespana|Islas españolas|Mallorca,Ibiza,Menorca,Tenerife,Lanzarote,Formentera,La Palma,La Gomera,El Hierro|Cabrera,Ons
geoespana|Autonomías|Andalucía,Aragón,Asturias,Canarias,Cantabria,Extremadura,Galicia,Cataluña,Navarra|Madrid,Murcia,Valencia,La Rioja
geomundo|Montes y desiertos|Sáhara,Gobi,Atacama,Everest,Teide,Kilimanjaro,Aconcagua,Mulhacén,Kalahari|Olimpo,Etna
geomundo,rio|Ríos del mundo|Nilo,Amazonas,Danubio,Misisipi,Ganges,Volga,Támesis,Orinoco,Sena|Rin,Congo,Plata
monumento|Monumentos|Torre Eiffel,Coliseo,Alhambra,Partenón,Taj Mahal,Big Ben,Stonehenge,Petra,Machu Picchu|Kremlin,Esfinge
arte|Pintores|Goya,Velázquez,Picasso,Dalí,Miró,Sorolla,Murillo,Rembrandt,Van Gogh|Botero,Greco,Monet
letras|Escritores|Cervantes,Lorca,Quevedo,Machado,Unamuno,Galdós,Bécquer,Góngora,Borges|Cortázar,Neruda,Larra
musica,compositor|Compositores|Mozart,Beethoven,Bach,Vivaldi,Chopin,Falla,Verdi,Wagner,Händel|Haydn,Liszt
musica|Bailes|Salsa,Tango,Vals,Flamenco,Jota,Samba,Bachata,Rumba,Chotis|Merengue,Sardana,Mambo,Fandango,Sevillanas
musica|Géneros musicales|Rock,Jazz,Reguetón,Ópera,Blues,Pop,Punk,Trap,Reggae|Rap,Techno,Flamenco,Salsa,Soul
musica|Percusión|Timbal,Maraca,Castañuelas,Pandereta,Xilófono,Cajón,Bongó,Gong,Bombo|Batería,Platillos,Triángulo,Tambor,Zambomba
juego|Juegos de mesa|Parchís,Ajedrez,Dominó,Monopoly,Trivial,Scrabble,Cluedo,Risk,Catan|Damas,Oca
juego,carta|Juegos de cartas|Mus,Brisca,Tute,Chinchón,Póker,Guiñote,Bridge,Cinquillo,Canasta|Uno,Mentiroso,Solitario,Escoba,Blackjack
juego,video|Videojuegos|Tetris,Minecraft,Fortnite,Pokémon,Zelda,Sonic,Among Us,Pacman,Sims|Mario,FIFA
dinero,pais|Monedas del mundo|Euro,Dólar,Yen,Rublo,Rupia,Yuan,Dirham,Dracma,Peseta|Libra,Peso,Franco,Corona,Real,Lira,Sol,Marco,Bolívar
medida|Unidades de medida|Litro,Gramo,Vatio,Voltio,Amperio,Hectárea,Milla,Pulgada,Yarda|Metro,Libra,Segundo,Pie,Grado,Nudo,Newton,Pascal
quimica|Elementos químicos|Hierro,Cobre,Zinc,Helio,Neón,Carbono,Oxígeno,Aluminio,Sodio|Oro,Plata,Mercurio,Plomo,Titanio,Uranio,Platino,El Hierro
zodiaco,espacio|Signos del zodiaco|Aries,Tauro,Géminis,Leo,Virgo,Escorpio,Sagitario,Capricornio,Acuario,Piscis|Libra,Cáncer
zodiaco,animal|Horóscopo chino|Rata,Buey,Tigre,Conejo,Dragón,Serpiente,Caballo,Cabra,Mono|Gallo,Perro,Cerdo
mito,espacio|Dioses griegos|Zeus,Hera,Atenea,Apolo,Ares,Hermes,Poseidón,Afrodita,Artemisa|Hades,Urano,Cronos
mito|Dioses del norte y Egipto|Thor,Odín,Loki,Ra,Isis,Osiris,Anubis,Horus,Freya|Seth
mito,fantasia|Seres mitológicos|Minotauro,Centauro,Pegaso,Medusa,Cíclope,Hidra,Quimera,Esfinge,Cerbero|Sirena,Fénix,Kraken
cuerpo|Huesos|Fémur,Tibia,Peroné,Cúbito,Húmero,Esternón,Clavícula,Cráneo,Costilla|Radio,Pelvis,Rótula
cuerpo|Órganos del cuerpo|Corazón,Pulmón,Hígado,Riñón,Cerebro,Estómago,Páncreas,Intestino,Bazo|Piel,Vejiga
salud,trabajo|Especialistas médicos|Cardiólogo,Dentista,Pediatra,Oculista,Cirujano,Psiquiatra,Dermatólogo,Neurólogo,Traumatólogo
salud|Enfermedades|Gripe,Varicela,Sarampión,Asma,Anemia,Otitis,Migraña,Alergia,Diabetes|Cáncer
queso,comida|Quesos|Manchego,Cabrales,Idiazábal,Tetilla,Brie,Gouda,Mozzarella,Roquefort,Parmesano|Torta,Burgos
comida|Tipos de pasta|Espagueti,Macarrones,Lasaña,Raviolis,Tallarines,Ñoquis,Fideos,Canelones,Tortellini
comida|Comida del mundo|Sushi,Cuscús,Ceviche,Fondue,Curry,Goulash,Risotto,Falafel,Musaca|Paella,Pizza,Taco,Kebab
cocina,jardin|Especias y hierbas|Orégano,Canela,Pimienta,Azafrán,Comino,Romero,Tomillo,Albahaca,Perejil|Laurel,Clavo,Vainilla,Menta
cocina|Verbos de cocina|Freír,Hervir,Asar,Hornear,Sofreír,Pelar,Rebozar,Marinar,Amasar|Batir,Cocer,Picar
huerta|Frutas tropicales|Mango,Papaya,Coco,Maracuyá,Guayaba,Aguacate,Lichi,Chirimoya,Pitaya|Piña,Kiwi,Plátano
huerta|Frutos secos|Almendra,Nuez,Avellana,Pistacho,Cacahuete,Anacardo,Castaña,Pipa,Piñón
huerta|Legumbres y cereales|Lenteja,Garbanzo,Alubia,Guisante,Haba,Arroz,Trigo,Maíz,Avena|Cebada,Soja
bebida|Cócteles y licores|Mojito,Daiquiri,Margarita,Ginebra,Vodka,Whisky,Tequila,Sangría,Caipiriña|Ron,Cosmopolitan,Manhattan
animal|Razas de perro|Caniche,Dálmata,Beagle,Chihuahua,Galgo,Mastín,Carlino,Husky,Labrador|Bóxer,Salchicha
animal|Crías de animales|Cachorro,Potro,Ternero,Cordero,Polluelo,Lechón,Cervatillo,Lobezno,Pichón|Cabrito,Osezno
animal|Reptiles y anfibios|Cocodrilo,Iguana,Camaleón,Tortuga,Rana,Salamandra,Lagartija,Víbora,Caimán|Serpiente,Cobra,Pitón,Boa,Sapo
animal|Peces|Salmón,Trucha,Sardina,Merluza,Lubina,Bacalao,Anchoa,Besugo,Lenguado|Atún,Raya,Piraña
animal|Mariscos|Gamba,Mejillón,Ostra,Langosta,Almeja,Percebe,Nécora,Vieira,Cigala|Cangrejo,Berberecho
animal,sonido|Sonidos de animales|Ladrido,Maullido,Mugido,Relincho,Rugido,Balido,Aullido,Rebuzno,Graznido|Trino,Zumbido
animal,casa|Casas de animales|Madriguera,Colmena,Hormiguero,Nido,Establo,Pocilga,Gallinero,Pecera,Guarida|Jaula,Corral,Cueva
deporte,combate|Artes marciales|Judo,Kárate,Taekwondo,Boxeo,Sumo,Aikido,Capoeira,Esgrima,Kung-fu
deporte|Pruebas de atletismo|Maratón,Jabalina,Pértiga,Vallas,Relevos,Longitud,Triatlón,Marcha,Obstáculos|Martillo,Disco,Peso,Altura
deporte|Deportes de agua|Surf,Natación,Waterpolo,Buceo,Remo,Vela,Piragüismo,Windsurf,Saltos
deporte,equipo,geoeuropa|Equipos de fútbol|Betis,Osasuna,Getafe,Villarreal,Espanyol,Juventus,Liverpool,Arsenal,Celta|Barcelona,Valencia,Sevilla,Chelsea
tela,ropa|Telas y tejidos|Algodón,Lana,Seda,Lino,Terciopelo,Franela,Poliéster,Encaje,Pana|Cuero,Vaquero,Raso
joya|Piedras preciosas|Rubí,Esmeralda,Zafiro,Diamante,Topacio,Amatista,Ópalo,Jade,Turquesa|Perla,Ámbar,Granate,Coral,Aguamarina
joya|Joyas|Anillo,Collar,Pulsera,Pendiente,Broche,Diadema,Tobillera,Medalla,Gargantilla|Reloj,Corona,Cadena,Colgante
peluqueria|En la peluquería|Flequillo,Tinte,Mechas,Rizos,Trenza,Coleta,Laca,Secador,Moño|Peine,Tijeras,Cepillo
transporte,agua,mar|Embarcaciones|Velero,Canoa,Yate,Submarino,Góndola,Kayak,Crucero,Ferri,Galeón|Barco,Barca,Balsa,Lancha
transporte,coche|Marcas de coches|Seat,Renault,Ford,Toyota,Audi,Volvo,Peugeot,Fiat,Honda|Mercedes,Citroën,BMW
tecno,marca|Empresas de tecnología|Google,Microsoft,Amazon,Samsung,Nokia,Intel,Sony,Huawei,Nvidia|Apple,Meta,Oracle
marca,ropa|Marcas de ropa|Zara,Nike,Adidas,Gucci,Puma,Levi's,Chanel,Reebok,Prada|Mango,Lacoste
marca,tienda|Supermercados|Mercadona,Carrefour,Lidl,Ikea,Aldi,Eroski,Decathlon,Fnac,Alcampo|Dia
trabajo,artista,peli,circo|Artistas|Bailarín,Actor,Cantante,Escultor,Director,Humorista,Pianista,Mimo,Titiritero|Payaso,Mago
trabajo,oficio|Oficios antiguos|Herrero,Molinero,Sereno,Alfarero,Afilador,Arriero,Boticario,Escriba,Cochero|Pastor,Barbero
justicia|En un juicio|Juez,Fiscal,Testigo,Jurado,Sentencia,Abogado,Acusado,Condena,Pruebas|Toga,Mazo,Martillo
crimen,justicia|Novela policíaca|Detective,Huella,Sospechoso,Coartada,Pista,Crimen,Lupa,Arma,Culpable|Testigo,Pruebas,Cadáver
teatro,peli|El teatro|Escenario,Telón,Actriz,Guion,Aplauso,Camerino,Ensayo,Comedia,Tragedia|Butaca,Actor,Palco,Papel
prensa|Un periódico|Titular,Portada,Columna,Entrevista,Editorial,Crónica,Redactor,Esquela,Anuncio|Artículo,Foto,Noticia
gramatica|Clases de palabras|Verbo,Adjetivo,Adverbio,Pronombre,Sustantivo,Preposición,Conjunción,Artículo,Interjección
gramatica,signo|Signos de escritura|Coma,Tilde,Guion,Paréntesis,Asterisco,Diéresis,Comillas,Interrogación,Exclamación|Punto,Almohadilla,Barra
mates|Matemáticas|Suma,Ecuación,Fracción,División,Raíz,Potencia,Resta,Porcentaje,Logaritmo|Producto,Función,Matriz,Derivada
mates,forma|Cuerpos geométricos|Esfera,Pirámide,Cilindro,Prisma,Tetraedro,Dodecaedro,Cono,Icosaedro,Toroide|Cubo
historia|Pueblos antiguos|Romanos,Mayas,Incas,Aztecas,Fenicios,Vikingos,Egipcios,Persas,Íberos|Griegos,Celtas
historia,ciencia|Históricos|Napoleón,Cleopatra,Colón,Gandhi,Julio César,Einstein,Juana de Arco,Lincoln,Magallanes|Bolívar,Newton
ciencia|Científicos|Newton,Darwin,Galileo,Curie,Tesla,Pasteur,Hawking,Arquímedes,Copérnico|Einstein,Pascal,Volta
ciencia|Ramas de la ciencia|Astronomía,Botánica,Geología,Zoología,Genética,Ecología,Óptica,Mecánica,Anatomía|Física,Química,Biología
vivienda,hogar|Tipos de vivienda|Piso,Chalet,Iglú,Cabaña,Apartamento,Palacio,Mansión,Choza,Ático|Castillo,Estudio,Dúplex,Tienda
construccion,herramienta|En la obra|Cemento,Ladrillo,Andamio,Grúa,Hormigón,Casco,Hormigonera,Paleta,Viga|Albañil,Teja,Pala,Plano
espacio,fisica|En el espacio|Cohete,Astronauta,Satélite,Telescopio,Órbita,Cráter,Galaxia,Cometa,Asteroide|Estrella,Luna,Sol,Nave
geologia|Formas del relieve|Montaña,Valle,Cabo,Golfo,Península,Volcán,Acantilado,Bahía,Meseta|Isla,Río,Cascada,Llanura
peli|Géneros de cine|Terror,Suspense,Western,Musical,Documental,Animación,Bélico,Romance,Aventuras|Comedia,Drama,Acción
peli,disney,fantasia,cuento|Disney y Pixar|Bambi,Dumbo,Coco,Vaiana,Frozen,Ratatouille,Mulán,Hércules,Tarzán|Up,Cars,Aladdín,Pinocho
peli,heroe|Superhéroes|Batman,Superman,Spiderman,Hulk,Iron Man,Catwoman,Aquaman,Lobezno,Wonder Woman|Thor,Flash,Robin
serie|Dibujos animados|Doraemon,Bob Esponja,Pokémon,Heidi,Shin Chan,Pocoyó,Peppa Pig,Garfield,Popeye|Simpson,Snoopy
nombre|Reyes de España|Felipe,Alfonso,Fernando,Carlos,Isabel,Juan Carlos,Sancho,Ramiro,Amadeo|Luis,José
adorno,ropa|Material de costura|Aguja,Hilo,Dedal,Botón,Alfiler,Cremallera,Tijeras,Patrón,Bobina|Tela,Cinta,Metro
baile,toros,navidad|Fiestas populares|Fallas,Sanfermines,Tomatina,Carnaval,Romería,Verbena,Feria de Abril,Semana Santa,Moros y Cristianos|Navidad
oficina|En la oficina|Grapadora,Fotocopia,Reunión,Informe,Archivador,Jefe,Nómina,Agenda,Escritorio|Impresora,Carpeta,Silla
banco|En el banco|Cajero,Hipoteca,Préstamo,Cuenta,Interés,Ahorro,Transferencia,Ventanilla,Deuda|Tarjeta,Caja
religion|Una iglesia|Altar,Campanario,Sacristía,Púlpito,Cirio,Confesionario,Pila,Retablo,Órgano|Cruz,Banco,Cura,Misa,Velas
`,
        D: `
geomundo,capital|Otras capitales|Tirana,Riga,Canberra,Nairobi,Oslo,Katmandú,Rabat,Vilna,Taskent|Lima,Sofía
geomundo|Islas del mundo|Creta,Sicilia,Madagascar,Tasmania,Groenlandia,Borneo,Capri,Malta,Bali|Java,Cuba,Chipre
geoespana|Gentilicios curiosos|Gaditano,Onubense,Abulense,Conquense,Ilicitano,Pacense,Oscense,Donostiarra,Vallisoletano
geoamerica|Estados de EE. UU.|Texas,Alaska,Nevada,Ohio,Florida,Utah,Oregón,Kansas,Hawái|Washington,Georgia,Nueva York
animal|Grupos de animales|Rebaño,Manada,Enjambre,Jauría,Bandada,Piara,Banco,Recua,Cardumen
animal|Gatos y caballos|Persa,Siamés,Angora,Bengalí,Esfinge,Percherón,Frisón,Mustang,Appaloosa|Árabe
animal|Animales extinguidos|Dodo,Mamut,Tilacino,Megalodón,Bucardo,Uro,Trilobites,Velociraptor,Quagga
animal|Mamíferos raros|Ornitorrinco,Pangolín,Tapir,Okapi,Armadillo,Equidna,Lémur,Narval,Ocelote
cuerpo|Músculos|Bíceps,Tríceps,Deltoides,Glúteo,Pectoral,Cuádriceps,Abductor,Trapecio,Sóleo|Gemelo,Dorsal
cuerpo,cara|Ojo y oído|Retina,Córnea,Iris,Pupila,Tímpano,Yunque,Cóclea,Párpado,Cristalino|Martillo,Estribo,Caracol
espacio|Lunas y estrellas|Orión,Casiopea,Andrómeda,Perseo,Europa,Ganimedes,Titán,Calisto,Osa Mayor|Fobos,Lira,Centauro,Hércules,Pegaso
quimica|Metales y aleaciones|Bronce,Latón,Acero,Titanio,Platino,Wolframio,Níquel,Estaño,Cromo|Hierro,Cobre,Aluminio,Oro,Plata,Plomo
medida|Aparatos de medir|Termómetro,Barómetro,Báscula,Cronómetro,Sismógrafo,Altímetro,Velocímetro,Anemómetro,Cartabón|Metro,Regla,Reloj,Nivel,Compás
miedo,mente|Fobias|Claustrofobia,Aracnofobia,Agorafobia,Acrofobia,Hidrofobia,Coulrofobia,Xenofobia,Hematofobia,Nomofobia
gramatica|Figuras literarias|Metáfora,Hipérbole,Anáfora,Aliteración,Oxímoron,Símil,Ironía,Paradoja,Elipsis|Epíteto
gramatica,palindromo|Palíndromos|Oso,Ana,Reconocer,Radar,Anilina,Somos,Rotor,Salas,Sometemos|Ojo,Ala,Oro|=
letras|Quijote y Celestina|Sancho Panza,Dulcinea,Rocinante,Calisto,Melibea,Maritornes,Pármeno,Rucio,Sansón Carrasco|Celestina,Sempronio
letras|De Shakespeare|Hamlet,Otelo,Macbeth,Julieta,Romeo,Ofelia,Shylock,Lear,Yago|Puck,Próspero
letras|Géneros literarios|Oda,Elegía,Sátira,Fábula,Epopeya,Ensayo,Égloga,Soneto,Entremés|Novela,Cuento,Tragedia,Comedia,Poema
arte|Movimientos artísticos|Cubismo,Barroco,Gótico,Impresionismo,Surrealismo,Románico,Rococó,Pop Art,Fauvismo|Renacimiento
arte,construccion|Arquitectura|Capitel,Friso,Bóveda,Cúpula,Arco,Pilar,Frontón,Contrafuerte,Gárgola|Columna,Fuste,Arbotante
arte|Técnicas de pintura|Acuarela,Óleo,Fresco,Pastel,Carboncillo,Témpera,Grabado,Collage,Sanguina|Boceto
musica|En la partitura|Corchea,Pentagrama,Clave,Compás,Semitono,Bemol,Negra,Sostenido,Silencio|Blanca,Redonda,Fusa,Nota
musica|Tempos y matices|Allegro,Adagio,Andante,Presto,Forte,Crescendo,Lento,Vivace,Moderato|Largo,Piano
musica|Voces y grupos|Soprano,Tenor,Barítono,Orquesta,Coro,Contralto,Cuarteto,Tuna,Dúo|Bajo,Banda,Trío
historia,geomundo|Batallas|Waterloo,Lepanto,Trafalgar,Termópilas,Stalingrado,Normandía,Maratón,Bailén,Numancia|Guernica,Covadonga
historia,armas|Armas antiguas|Catapulta,Ballesta,Lanza,Hacha,Arcabuz,Cimitarra,Mosquete,Daga,Honda|Espada,Arco,Maza,Sable
historia|Emperadores|Nerón,Augusto,Calígula,Trajano,Adriano,Tiberio,Vespasiano,Cómodo,Constantino|Julio César,Tito,Claudio
filosofia|Filósofos|Platón,Aristóteles,Sócrates,Descartes,Kant,Nietzsche,Séneca,Hume,Ortega y Gasset|Marx,Pascal,Unamuno
inventos|Inventores|Edison,Gutenberg,Bell,Nobel,Braille,Peral,Morse,Diésel,Zeppelin|Tesla,Volta,Marconi
mar,clima|Vientos|Levante,Cierzo,Tramontana,Siroco,Alisio,Poniente,Mistral,Galerna,Monzón|Tifón,Brisa
mar,transporte|Partes de un barco|Proa,Popa,Babor,Estribor,Quilla,Mástil,Timón,Cubierta,Camarote|Ancla,Vela,Casco,Puente
geologia|Rocas y minerales|Granito,Mármol,Cuarzo,Pizarra,Basalto,Yeso,Pirita,Obsidiana,Caliza|Sal,Talco,Arenisca
geologia|Eras geológicas|Jurásico,Triásico,Cretácico,Cámbrico,Pérmico,Devónico,Pleistoceno,Holoceno,Mioceno
clima|Nubes y fenómenos|Cirro,Cúmulo,Estrato,Nimbo,Aurora,Ventisca,Tornado,Arcoíris,Calima|Niebla,Tormenta
botanica|Partes de una planta|Tallo,Pétalo,Estambre,Pistilo,Savia,Cáliz,Polen,Clorofila,Corteza|Hoja,Raíz,Flor,Semilla,Fruto,Sépalo
botanica|Setas y hongos|Níscalo,Boletus,Champiñón,Trufa,Amanita,Rebozuelo,Shiitake,Colmenilla,Levadura|Moho,Seta
ropa,historia|Prendas de otra época|Toga,Miriñaque,Corsé,Levita,Jubón,Gorguera,Polaina,Túnica,Chistera|Capa,Peluca,Peplo
ropa,cabeza|Para la cabeza|Boina,Turbante,Bombín,Tiara,Casco,Mitra,Pamela,Birrete,Montera|Corona,Sombrero,Gorra,Peluca,Velo
juego,ajedrez|Ajedrez|Alfil,Peón,Enroque,Jaque,Tablas,Gambito,Clavada,Fianchetto,Zugzwang|Torre,Rey,Dama,Caballo
juego,azar|El casino|Ruleta,Croupier,Tragaperras,Fichas,Bacarrá,Apuesta,Blackjack,Banca,Farol|Dados,Póker,Bote,Baraja
baile|Ballet y danza|Tutú,Puntas,Arabesque,Plié,Pirueta,Barra,Coreografía,Maillot,Relevé|Bailarín
tecno|Programación|Python,JavaScript,Ruby,Cobol,Pascal,Swift,Kotlin,Fortran,Rust|Java,Basic
tecno|Jerga de internet|Meme,Hashtag,Emoji,Spam,Troll,Streamer,Influencer,Banear,Spoiler|Viral,Virus,Muro,Bot
cocina|Técnicas de cocina|Juliana,Brunoise,Confitar,Flambear,Escaldar,Glasear,Papillote,Baño María,Macerar|Asar,Freír
bebida|Tipos de café|Cortado,Capuchino,Expreso,Solo,Americano,Latte,Manchado,Descafeinado,Bombón|Carajillo,Largo
bebida|Uvas y vinos|Tempranillo,Garnacha,Verdejo,Albariño,Rioja,Merlot,Chardonnay,Rueda,Moscatel|Jerez,Burdeos,Cava
comida|Panes y masas|Chapata,Brioche,Focaccia,Baguette,Hojaldre,Mollete,Pita,Hogaza,Naan|Pan,Torta,Molde
comida|Salsas|Alioli,Mayonesa,Pesto,Bechamel,Tártara,Mojo,Boloñesa,Romesco,Holandesa|Tomate,Mostaza,Curry
arcano|Cartas del tarot|El Loco,La Torre,La Luna,El Ermitaño,La Justicia,El Diablo,La Emperatriz,El Colgado,La Muerte|El Sol,El Mago
religion,ropa|La Iglesia|Papa,Obispo,Cardenal,Sotana,Casulla,Monaguillo,Abad,Nuncio,Diácono|Mitra,Cura,Capilla
militar|Rangos militares|Capitán,Sargento,Coronel,Cabo,Teniente,General,Alférez,Almirante,Brigada|Soldado,Comandante
circo,toros,ropa|En la plaza de toros|Muleta,Capote,Banderilla,Ruedo,Picador,Tendido,Estoque,Faena,Burladero|Montera,Toro
teatro|Autores de teatro|Lope de Vega,Calderón,Molière,Sófocles,Ibsen,Beckett,Mihura,Eurípides,Zorrilla|Shakespeare,Lorca,Tirso
juegopal,cumple,deporte|Cosas que se pinchan|Balón,Rueda,Globo,Teléfono,Aceituna,Vena,Burbuja,Enlace,Disco
juegopal,animal,herramienta,miedo,cocina|Cosas con dientes|Peine,Sierra,Ajo,Engranaje,Cremallera,Tiburón,Tenedor,Rastrillo,Vampiro|León,Sello,Llave
juegopal,jardin,huerta,cole,botanica,escuela|Cosas con hojas|Libro,Árbol,Puerta,Calendario,Cuaderno,Espada,Lechuga,Cuchillo,Trébol
juegopal,musica,tecno,oficina,banco|Cosas con teclas|Piano,Ordenador,Calculadora,Acordeón,Órgano,Mando,Cajero,Clavecín,Máquina de escribir|Teléfono
juegopal,animal,fantasia,mito|Cosas con alas|Avión,Ángel,Mariposa,Cupido,Sombrero,Hada,Compresa,Murciélago,Pegaso|Pájaro,Dragón
juegopal,transporte,coche,deporte,bebe|Cosas con ruedas|Patín,Maleta,Carro,Skate,Camión,Triciclo,Quad,Andador,Carretilla|Coche,Bicicleta,Moto,Tren
juegopal|Cosas que se rompen|Récord,Hielo,Silencio,Promesa,Corazón,Código,Relación,Contrato,Filas
juegopal|Cosas que se guardan|Secreto,Rencor,Cama,Silencio,Luto,Distancias,Partida,Archivo,Turno
juegopal,juego,playa,fiesta|Cosas que se tiran|Dado,Dardo,Basura,Anzuelo,Penalti,Piedra,Confeti,Triple,Bomba|Toalla,Moneda
juegopal,musica|Cosas que se tocan|Timbre,Guitarra,Lotería,Fondo,Claxon,Techo,Tambor,Madera,Narices
juegopal,cumbre,espacio,historia|Tienen corona|Rey,Reina,Piña,Diente,Reloj,Miss,Emperador,Princesa,Sol
juegopal,musica,deporte|Tienen cuerdas|Violín,Marioneta,Raqueta,Arpa,Ring,Polea,Tendedero,Guitarra,Escalador|Barco,Arco
juegopal,animal,clima,bebida|___ de mar|Lobo,Estrella,Caballito,Brisa,Erizo,Agua,Golpe,Pepino,Anémona|Sal
juegopal|___ de vida|Seguro,Esperanza,Forma,Estilo,Ritmo,Calidad,Fe,Nivel,Señales
juegopal|Punto ___|Final,Muerto,Seguido,Cardinal,Ciego,Débil,Aparte,Limpio,Fuerte
juegopal|Medio ___|Ambiente,Día,Campo,Tiempo,Pensionista,Oriente,Limón,Litro,Hermano|Kilo,Punto
juegopal,bebida|Agua ___|Bendita,Oxigenada,Mineral,Dulce,Destilada,Salada,Con gas,Potable,Del grifo
juegopal,color,jardin,joya|Colores que son cosas|Naranja,Rosa,Violeta,Salmón,Turquesa,Burdeos,Coral,Mostaza,Chocolate|Granate,Lila,Fucsia
juegopal,color,huerta|___ verde o roja|Luz,Zona,Alerta,Cruz,Tarjeta,Alfombra,Línea,Salsa,Caperucita|Judía,Chiste
juegopal,animal|Animal y otra cosa|Gato,Mono,Ratón,Carpa,Raya,Araña,Mariposa,Caracol,Burro|Toro,Grulla,Zorro,Oso,Caballo
juegopal,familia|«Madre» o «padre»|Placa,Patria,Santo,Nuestro,Tierra,Naturaleza,Célula,Superiora,Adoptivo
juegopal,numero|Esconden un número|Bizcocho,Bronce,Paciencia,Adosado,Estrés,Soldados,Docente,Acero,Dosel||UNO,DOS,TRES,SEIS,SIETE,OCHO,ONCE,DOCE,CERO,CIEN
`
    };
    /** Sin tildes, en mayúsculas y en singular (para comparar «Globo» y «Globos»). */
    const plain = (w) => w.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const norm = (w) => plain(w).replace(/(?<=[AEIOU])S$|(?<=[^AEIOU])ES$/, '');
    const CATS = [];
    for (const lv of ['F', 'M', 'D']) RAW[lv].trim().split('\n').forEach((line, i) => {
        const [fam, name, words, ban, rule] = line.split('|'), w = words.split(',');
        CATS.push({ id: lv + i, lv, fams: fam.split(','), name, words: w, keys: w.map(norm), ban: ban ? ban.split(',').map(norm) : [],
            hides: rule && rule !== '=' ? rule.split(',') : null, palindrome: rule === '=' });
    });
    const isPal = (w) => { const x = plain(w).replace(/[^A-ZÑ]/g, ''); return x.length > 2 && x === [...x].reverse().join(''); };
    /** ¿Pueden salir en la misma partida? Ninguna carta de una debe valer para la otra. */
    function compatible(a, b) {
        if (a === b || a.fams.some(f => b.fams.includes(f))) return false;
        if (a.keys.some(k => b.keys.includes(k) || b.ban.includes(k)) || b.keys.some(k => a.ban.includes(k))) return false;
        for (const [x, y] of [[a, b], [b, a]]) {
            if (x.hides && y.words.some(w => x.hides.some(h => plain(w).includes(h)))) return false;
            if (x.palindrome && y.words.some(isPal)) return false;
        }
        return true;
    }
    Nexus.games.connectionsBank = { CATS, norm, plain, isPal, compatible };
})();
export const connectionsBank = Nexus.games.connectionsBank;
