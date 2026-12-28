import { Nexus } from '../../core/namespace.js';
/* ============================================================
   NEXUS ARCADE · games/crossword/bank.js
   Banco de Acróstico.
   FRASES (la columna que cruza las 20 líneas):  tema|frase|pista
     Tienen que sumar 20 letras justas (sin contar espacios).
   PALABRAS (las líneas):  respuesta|definición
     De 4 a 9 letras; pueden ser dos palabras («Nueva York»).
   Niveles: F fácil · M medio · D difícil (el diario sólo usa F y M).
   A estas palabras se suman las del Pasapalabra (logic.js).
   ============================================================ */
(function () {
    'use strict';
    const PHRASES = {
        F: `
Refrán|Más vale tarde que nunca|Consuelo para el que llega con retraso
Refrán|Al mal tiempo buena cara|Consejo para tomarse bien los problemas
Refrán|Cada oveja con su pareja|Cada uno se junta con los suyos
Refrán|Más vale maña que fuerza|La habilidad gana a los músculos
Frase hecha|Echar una mano a un amigo|Ayudar a alguien que te importa
Frase hecha|Pasar la noche en blanco|No pegar ojo
Frase hecha|Poner la mano en el fuego|Estar segurísimo de alguien
Frase hecha|Tener la piel de gallina|Lo que pasa con el frío o la emoción
Frase hecha|Buscar tres pies al gato|Complicar lo que es sencillo
Frase hecha|Subirse por las paredes|Estar muy, muy enfadado
Cuento|El flautista de Hamelín|Se llevó a todos los ratones con su música
Cuento|El zapato de Cenicienta|Se perdió al dar las doce
Cuento|La sirenita de Andersen|Cambió su voz por unas piernas
Cuento|La lámpara maravillosa|La frota Aladino y sale un genio
Cuento|Pinocho y Pepito Grillo|El muñeco de madera y su conciencia
Libro|El principito y el zorro|Se hicieron amigos en el desierto
Cómic|Tintín y Milú en el Tíbet|El reportero y su perro, en la nieve
Libro|Don Quijote de la Mancha|Luchó contra molinos de viento
Canción infantil|Vamos a contar mentiras|Por el mar corren las liebres…
Canción infantil|Estrellita dónde estás|Quiero verte titilar
Canción infantil|Sana sana culito de rana|Se canta cuando te haces daño
En el cole|La tabla de multiplicar|Siete por ocho, cincuenta y seis
En el cole|Los deberes para mañana|Lo que se hace por la tarde en casa
Para comer|Una tortilla de patatas|¿Con cebolla o sin cebolla?
Para comer|Zumo de naranja natural|Recién exprimido, para desayunar
Para comer|Una tarta de cumpleaños|Lleva velas encima
Para comer|Una pizza cuatro quesos|Redonda y con mucho lácteo
Para comer|Huevos fritos con jamón|Se mojan con pan
Para comer|Arroz con leche y canela|Postre blanco con polvo marrón
Para comer|Un bocadillo de chorizo|Merienda entre pan y pan
De fiesta|Un regalo de cumpleaños|Viene envuelto una vez al año
De fiesta|Una fiesta de disfraces|Cada invitado va de algo distinto
En el circo|Un conejo en la chistera|El truco más famoso de un mago
En el zoo|Una manada de elefantes|Van juntos y con trompa
Deportes|Una carrera de caballos|Se corre en el hipódromo
Antes de dormir|Un beso de buenas noches|El último mimo del día
Vacaciones|Vacaciones en la granja|Verano entre vacas y gallinas
Viajes|La torre Eiffel de París|Hierro francés de 330 metros
Viajes|Las pirámides de Egipto|Tumbas de los faraones
Cine y tebeos|Superhéroes al rescate|Llegan con capa a salvar el mundo
En el cielo|Un eclipse total de Luna|La sombra de la Tierra la tapa entera
Cuento|El tesoro de los piratas|Está enterrado y marcado en un mapa
En la nieve|Un muñeco con zanahoria|Bola sobre bola, bufanda y nariz naranja
En el cole|La clase de matemáticas|Sumas, restas y problemas
Para comer|La merienda de los niños|Lo que se toma al salir del cole
En la playa|El vuelo de las gaviotas|Aves blancas sobre el mar
En el campo|La colmena de las abejas|Allí se fabrica la miel
Deportes|Marcar un gol de penalti|Acertar desde los once metros
Deportes|La copa de los campeones|La levanta el capitán del mejor equipo
Colores|El color de la esperanza|O sea, el verde
En el espacio|La nave de los marcianos|Un platillo que viene de otro planeta
Frase hecha|Estar como una regadera|Hacer locuras
Frase hecha|Tener la última palabra|Ser quien decide al final
`,
        M: `
Refrán|Quien mal anda mal acaba|La mala vida pasa factura
Refrán|Quien espera desespera|La paciencia tiene un límite
Refrán|Un clavo saca otro clavo|Un nuevo amor cura el anterior
Refrán|Unos nacen con estrella|…y otros nacen estrellados
Frase hecha|Poner el dedo en la llaga|Señalar justo lo que más duele
Frase hecha|Hacer de tripas corazón|Aguantar aunque cueste mucho
Frase hecha|Hacer el agosto en enero|Ganar mucho fuera de temporada
Frase hecha|Poner pies en polvorosa|Salir huyendo a toda prisa
Frase hecha|Llevarse el gato al agua|Salir ganador de una disputa
Frase hecha|Sacar los trapos sucios|Contar en público lo que avergüenza
Frase hecha|Caérsele la casa encima|No soportar estar encerrado
Frase hecha|Estar hasta las narices|No aguantar más
Frase hecha|Con la mano en el corazón|Con total sinceridad
Teatro|La casa de Bernarda Alba|Cinco hijas y ocho años de luto
Novela|Los pilares de la tierra|Una catedral medieval, de Ken Follett
Novela|La casa de los espíritus|Los Trueba, según Isabel Allende
Novela|El conde de Montecristo|La gran venganza de Edmundo Dantés
Cine|Lo que el viento se llevó|Escarlata O'Hara y la guerra de Secesión
Cine|El imperio contraataca|Donde Luke descubre quién es su padre
Cine|Cantando bajo la lluvia|Gene Kelly, un paraguas y una farola
Cine|Desayuno con diamantes|Audrey Hepburn ante un escaparate de joyas
Cine|Doce hombres sin piedad|Un jurado encerrado a deliberar
Cine|Por un puñado de dólares|Clint Eastwood, poncho y Sergio Leone
Cine|El planeta de los simios|Charlton Heston entre monos que hablan
Monumento|El acueducto de Segovia|Obra romana de piedra sin argamasa
Monumento|El palacio de Versalles|Residencia del Rey Sol
Monumento|La basílica de San Pedro|El mayor templo del Vaticano
Monumento|La Gran Esfinge de Guiza|Cuerpo de león y cabeza humana
Monumento|La plaza Mayor de Madrid|Cuadrada, con soportales y Felipe III
Monumento|El parque Güell de Gaudí|Mosaicos y un dragón en Barcelona
Lugar|Santiago de Compostela|Meta de miles de peregrinos
Lugar|Las cataratas de Iguazú|Entre Argentina y Brasil
Lugar|La Gran Barrera de Coral|El mayor arrecife del planeta
Fiesta|Los carnavales de Cádiz|Chirigotas y comparsas
Historia|La Revolución Francesa|Libertad, igualdad y fraternidad
Historia|La conquista de Granada|Los Reyes Católicos, 1492
Historia|La batalla de Trafalgar|La última victoria de Nelson
Historia|La muerte de Julio César|Los idus de marzo
Ciencia|El teorema de Pitágoras|La hipotenusa y los catetos
Ciencia|La fuerza de la gravedad|Lo que hizo caer la manzana de Newton
Ciencia|La velocidad del sonido|Unos 340 metros por segundo
Arte|La Gioconda de Leonardo|La sonrisa más famosa del Louvre
Arte|El David de Miguel Ángel|Mármol de cinco metros en Florencia
Música|Para Elisa de Beethoven|La pieza de piano que todos han intentado tocar
Frase hecha|La luz al final del túnel|La esperanza cuando todo va mal
Frase hecha|Tener mariposas dentro|Estar enamorado
Frase hecha|Más viejo que Matusalén|Con muchísimos años, como el abuelo de Noé
Frase hecha|La gota que colma el vaso|Lo que acaba con la paciencia
Frase hecha|Pensar en las musarañas|Estar distraído
Frase hecha|Darse aires de grandeza|Creerse más que los demás
Frase hecha|Dar calabazas a alguien|Rechazar a un pretendiente
Frase hecha|Tener los días contados|Estar cerca del final
Historia|La erupción del Vesubio|Sepultó Pompeya en el año 79
Historia|El asesinato de Kennedy|Dallas, 22 de noviembre de 1963
Cine|La dolce vita de Fellini|Anita Ekberg en la Fontana di Trevi
`,
        D: `
Poesía|Caminante no hay camino|Machado: se hace al andar
Poesía|Juventud divino tesoro|Rubén Darío: ya te vas para no volver
Novela|San Manuel Bueno mártir|Unamuno: un párroco que ha perdido la fe
Novela|La peste de Albert Camus|Orán, en cuarentena
Novela|Ana Karenina de Tolstói|Adulterio ruso que acaba en las vías del tren
Novela|Los hermanos Karamázov|Dostoievski: Dimitri, Iván y Aliosha
Novela|La conjura de los necios|Ignatius J. Reilly, en Nueva Orleans
Novela|Un mundo feliz de Huxley|Distopía con soma y castas de laboratorio
Teatro|El jardín de los cerezos|Chéjov: una finca que hay que subastar
Teatro|La venganza de don Mendo|Muñoz Seca y su parodia medieval
Ópera|El anillo del nibelungo|Tetralogía de Wagner
Pintura|Impresión sol naciente|El cuadro de Monet que bautizó un movimiento
Pintura|Los jugadores de cartas|Serie de Cézanne en una taberna
Historia|La batalla de Guadalete|Donde cayó don Rodrigo, en 711
Historia|La batalla de Covadonga|Don Pelayo empieza la Reconquista
Historia|El Tratado de Versalles|Impuso las reparaciones a Alemania en 1919
Cine|Muerte entre las flores|Gánsteres de los Coen y un sombrero en el bosque
Cine|Centauros del desierto|John Ford: John Wayne busca a su sobrina
Historia|Los mosaicos de Pompeya|Teselas que conservó la ceniza
Historia|La batalla de Gaugamela|Alejandro derrota a Darío III
Historia|El asedio de Leningrado|Casi novecientos días de cerco alemán
Historia|El motín del té de Boston|Un cargamento británico acaba en el agua, 1773
Teatro|Las aves de Aristófanes|Comedia griega con una ciudad en las nubes
Novela|El hombre sin atributos|La obra inacabada de Robert Musil
Novela|El beso de la mujer araña|Manuel Puig: dos presos y muchas películas
Ensayo|La rebelión de las masas|Ortega y Gasset, sobre el hombre medio
Poesía|Residencia en la tierra|El Neruda más surrealista
Poesía|La rima cincuenta y tres|Bécquer: volverán las oscuras golondrinas
Música|La sinfonía fantástica|Berlioz y su idea fija
Música|El clave bien temperado|Bach en todos los tonos mayores y menores
Pintura|El tránsito de la Virgen|Mantegna, en el Museo del Prado
Ciencia|La hipótesis de Riemann|Los ceros de la función zeta
`
    };

    const WORDS = {
        F: `
Pizarra|En ella escribe el profesor
Mochila|Se lleva a la espalda con los libros
Estuche|Guarda los lápices y las gomas
Tijeras|Sirven para cortar papel
Pegamento|Une dos trozos de papel
Rotulador|Pinta con tinta y tiene tapón
Cuaderno|Sus hojas pueden ser de cuadros o de rayas
Recreo|Descanso para jugar en el colegio
Alumno|Va a clase a aprender
Maestra|Enseña a los niños en el cole
Patio|Donde se juega en el colegio
Lápiz|Escribe y se borra con goma
Regla|Mide y ayuda a hacer líneas rectas
Tomate|Rojo y redondo, va en la ensalada
Lechuga|Hojas verdes de la ensalada
Patata|Frita es la guarnición favorita
Cebolla|Hace llorar al cortarla
Zanahoria|Naranja y alargada; les gusta a los conejos
Pepino|Verde y alargado, muy fresco
Plátano|Fruta amarilla que se pela con la mano
Sandía|Fruta enorme, verde por fuera y roja por dentro
Melón|Fruta grande de verano, amarilla o verde
Cereza|Fruta roja que cuelga de dos en dos
Piña|Fruta tropical con corona de hojas
Melocotón|Fruta de piel suave como el terciopelo
Galleta|Dulce plano que se moja en la leche
Chocolate|Dulce que se hace con cacao
Mermelada|Fruta y azúcar para untar en la tostada
Queso|Se hace con leche y les gusta a los ratones
Yogur|Lácteo que se come con cucharilla
Bocadillo|Pan con algo dentro
Macarrón|Pasta en forma de tubo
Pizza|Comida italiana redonda con queso y tomate
Tostada|Rebanada de pan pasada por el calor
Tortilla|Se hace con huevos batidos
Jamón|Sale de la pata del cerdo
Sopa|Caldo caliente con fideos
Azúcar|Endulza el café
Tenedor|Cubierto que pincha
Cuchillo|Cubierto que corta
Plato|En él se sirve la comida
Vaso|Recipiente para beber
Nevera|Mantiene fría la comida
Horno|Donde se hacen el pan y los bizcochos
Sartén|En ella se fríen los huevos
Silla|Mueble con respaldo para sentarse
Mesa|Mueble de cuatro patas donde se come
Sofá|Asiento blando para varias personas
Armario|Mueble donde se cuelga la ropa
Cama|En ella se duerme
Almohada|Donde se apoya la cabeza al dormir
Manta|Abriga en la cama
Lámpara|Da luz a la habitación
Ventana|Se abre para que entre el aire
Puerta|Se abre con la llave
Escalera|Tiene peldaños
Ascensor|Sube y baja pisos sin cansarte
Tejado|Parte de arriba de una casa
Cocina|Habitación donde se guisa
Ducha|Lluvia para lavarse
Toalla|Seca el cuerpo después del baño
Champú|Lava el pelo
Peine|Desenreda el pelo
Cepillo|El de dientes se usa tres veces al día
Zapato|Calzado con suela y cordones
Calcetín|Se pone en el pie antes de calzarse
Pantalón|Prenda con dos perneras
Falda|Prenda que cae desde la cintura
Abrigo|Prenda larga para el invierno
Bufanda|Tela larga que abriga el cuello
Guante|Abriga la mano, dedo a dedo
Gorro|Cubre la cabeza cuando hace frío
Sombrero|Lo llevan los vaqueros en la cabeza
Botón|Pequeño y redondo, cierra la camisa
Pijama|Ropa de dormir
Bañador|Ropa para la piscina
Paraguas|Se abre cuando llueve
Perro|El mejor amigo del hombre
Conejo|Tiene orejas largas y da saltos
Tortuga|Lleva la casa a cuestas y va despacio
Tigre|Gran felino con rayas
Oveja|De ella se saca la lana
Cerdo|Animal rosa de granja con el rabo rizado
Vaca|Da leche y dice mu
Gallo|Canta al amanecer
Pato|Ave que nada y hace cuac
Loro|Ave de colores que repite palabras
Búho|Ave nocturna de ojos enormes
Pingüino|Ave de los hielos que no vuela
Tiburón|Pez grande con muchos dientes
Pulpo|Tiene ocho brazos con ventosas
Cangrejo|Tiene pinzas y anda de lado
Medusa|Transparente, flota en el mar y pica
Serpiente|Reptil largo sin patas
Cocodrilo|Reptil de río con una boca enorme
Rana|Verde, salta y croa en la charca
Araña|Tiene ocho patas y teje una tela
Mosca|Insecto volador muy pesado en verano
Mosquito|Insecto que pica y zumba de noche
Mariquita|Insecto rojo con puntos negros
Caracol|Lleva concha y deja baba
Canguro|Salta por Australia con su cría en la bolsa
Cebra|Parece un caballo con rayas
Camello|Tiene dos jorobas
Panda|Oso blanco y negro que come bambú
Koala|Animal gris que duerme abrazado al eucalipto
Ardilla|Roedor de cola peluda que come nueces
Pollito|Cría amarilla que dice pío
Playa|Donde se hacen castillos de arena
Montaña|Elevación muy alta del terreno
Bosque|Lugar lleno de árboles
Desierto|Lugar seco lleno de dunas
Volcán|Montaña que echa lava
Cascada|Agua de un río que cae desde lo alto
Nieve|Cae blanca y fría en invierno
Lluvia|Agua que cae de las nubes
Tormenta|Trae truenos y relámpagos
Arcoíris|Siete colores en el cielo tras llover
Viento|Mueve las hojas y las cometas
Verano|Estación de las vacaciones y el calor
Otoño|Estación en que caen las hojas
Primavera|Estación de las flores
Coche|Tiene cuatro ruedas y volante
Moto|Vehículo de dos ruedas que se conduce con casco
Bicicleta|Va a pedales
Autobús|Lleva a muchos pasajeros por la ciudad
Camión|Vehículo grande que lleva mercancías
Tren|Va por raíles
Cohete|Viaja al espacio
Semáforo|Rojo, ámbar y verde en la calle
Bombero|Apaga incendios
Policía|Vigila la calle y detiene a los ladrones
Médico|Cura a los enfermos
Panadero|Trabaja de noche para que haya barras por la mañana
Cocinero|Lleva gorro alto y prepara platos
Payaso|Hace reír con su nariz roja
Pirata|Lleva parche y busca tesoros
Princesa|Hija del rey
Bruja|Vuela en escoba
Dragón|Animal de cuento que echa fuego
Fantasma|Atraviesa las paredes y asusta
Castillo|Tiene torres, almenas y foso
Corona|La lleva el rey en la cabeza
Tesoro|Está enterrado donde marca la equis
Muñeca|Juguete con forma de niña
Peluche|Muñeco blando para abrazar
Peonza|Juguete que gira sobre su punta
Cometa|Vuela sujeta con un hilo
Balón|Se patea en el fútbol
Tobogán|En el parque, te deslizas por él
Columpio|En el parque, te balanceas en él
Parchís|Juego de mesa con fichas y casillas de cuatro colores
Tambor|Se toca con baquetas
Trompeta|Instrumento de viento de metal con tres pistones
Violín|Se toca con un arco y se apoya en el hombro
Piano|Tiene teclas blancas y negras
Flauta|Se sopla y tiene agujeros; se toca en el cole
Teléfono|Sirve para llamar
Ordenador|Tiene pantalla, teclado y ratón
Televisor|En él se ven las series
Reloj|Marca la hora
Cámara|Hace fotos
Pelota|Redonda y bota
Piscina|Donde se nada en verano
Cine|Donde se ven películas con palomitas
Museo|Donde se exponen cuadros
Hotel|Donde se duerme en vacaciones
Maleta|Se llena de ropa para viajar
Lunes|Primer día de la semana
Viernes|Día que precede al fin de semana
Enero|Mes de los Reyes Magos
Agosto|Octavo mes, el de más calor
Diciembre|Mes de la Navidad
Rojo|Color de la sangre
Verde|Color de la hierba
Amarillo|Color del limón
Blanco|Color de la nieve
Negro|Color del carbón
Marrón|Color de la madera
Mano|Tiene cinco dedos
Rodilla|Se dobla al andar
Oreja|En ella se ponen los pendientes
Lengua|Con ella se saborea
Diente|Se lo lleva el Ratoncito Pérez
Barriga|Donde está el ombligo
Pulgar|El dedo más gordo de la mano
Abuelo|El padre de tu padre
Primo|El hijo de tu tío
Hermana|Tiene tus mismos padres
Bebé|Niño recién nacido
Vecino|Vive al lado
Amigo|Con él juegas y te lo cuentas todo
Triángulo|Figura de tres lados
Círculo|Figura redonda
Cuadrado|Figura de cuatro lados iguales
Docena|Doce unidades
Cien|Diez veces diez
Regalo|Se abre el día de tu cumpleaños
Globo|Se infla y puede explotar
Vela|Se sopla en la tarta
Disfraz|Se lleva en carnaval
Turrón|Dulce de Navidad con almendras
Belén|Se monta en Navidad con pastor y mula
Madrid|Capital de España
París|Capital de Francia
Roma|Capital de Italia
España|País de la paella y el flamenco
Italia|País con forma de bota
China|País de la Gran Muralla
Egipto|País de las pirámides
África|Continente de los leones y las jirafas
Europa|Continente donde está España
`,
        M: `
Nueva York|Ciudad de la estatua de la Libertad
Lisboa|Capital portuguesa
Berlín|Tuvo un muro hasta 1989
Londres|La baña el Támesis
Atenas|Ciudad del Partenón
Moscú|Ciudad de la Plaza Roja
Venecia|Ciudad de las góndolas
Florencia|Cuna del Renacimiento
Estambul|Antes fue Constantinopla
Dublín|Capital de Irlanda
Bruselas|Capital de Bélgica
Viena|Capital del vals
Praga|Capital checa
Budapest|Capital de Hungría
Varsovia|Capital polaca
Oslo|Capital noruega
Tokio|Capital de Japón
Pekín|Capital de China
Lima|Capital del Perú
Bogotá|Capital de Colombia
Caracas|Capital de Venezuela
La Habana|Capital de Cuba
Sevilla|Ciudad de la Giralda
Granada|Ciudad de la Alhambra
Córdoba|Ciudad andaluza de la Mezquita
Zaragoza|Ciudad de la basílica del Pilar
Bilbao|Ciudad del Guggenheim vasco
Toledo|Ciudad de El Greco
Salamanca|Ciudad universitaria con una rana en la fachada
Pamplona|Ciudad de los sanfermines
Burgos|Ciudad de la catedral y la morcilla
Cáceres|Ciudad extremeña patrimonio de la Humanidad
Mallorca|La mayor de las Baleares
Tenerife|Isla del Teide
Galicia|Comunidad de las rías
Asturias|Tierra de sidra y fabada
Aragón|Comunidad de Huesca y Teruel
Navarra|Comunidad foral
Danubio|Río que pasa por Viena y Budapest
Amazonas|El río más caudaloso del mundo
Nilo|Río de Egipto
Tajo|El río más largo de la península
Sena|Río de París
Himalaya|Cordillera del Everest
Andes|Cordillera sudamericana
Pirineos|Separan España de Francia
Sáhara|El mayor desierto cálido
Siberia|Región rusa helada
Islandia|Isla de géiseres y volcanes
Noruega|País de los fiordos
Suecia|País de los premios Nobel
Finlandia|País de los mil lagos
Suiza|País de los relojes y las navajas
Grecia|Cuna de la democracia
Turquía|País entre Europa y Asia
Marruecos|Su capital es Rabat
Argentina|País del tango
Brasil|País del carnaval de Río
Chile|País largo y estrecho
México|País de los mariachis
Canadá|Lleva una hoja de arce en la bandera
Australia|País cuya capital es Canberra
Cervantes|Autor del Quijote
Quevedo|Escribió «El Buscón»
Góngora|Poeta culterano cordobés
Lorca|Autor de «Bodas de sangre»
Machado|Autor de «Campos de Castilla»
Bécquer|Autor de las «Rimas y leyendas»
Neruda|Nobel chileno de los «Veinte poemas de amor»
Borges|Autor argentino de «El Aleph»
Homero|Autor de «La Odisea»
Dickens|Autor de «Oliver Twist»
Verne|Autor de «La vuelta al mundo en ochenta días»
Kafka|Autor de «La metamorfosis»
Orwell|Autor de «1984»
Tolkien|Creó la Tierra Media
Hamlet|Príncipe danés de la duda
Otelo|El moro celoso de Shakespeare
Drácula|El conde de Transilvania
Sancho|Escudero gordinflón de la literatura
Dulcinea|La dama del Toboso
Rocinante|Caballo flaco de la literatura
Picasso|Pintó el «Guernica»
Velázquez|Pintó «Las Meninas»
Goya|Pintó «La maja desnuda»
Dalí|Pintó relojes blandos
Miró|Pintor catalán de estrellas y trazos infantiles
Van Gogh|Pintó girasoles y se cortó una oreja
Monet|Pintó nenúfares
Rembrandt|Pintó «La ronda de noche»
Leonardo|Pintó la Gioconda
Gaudí|Arquitecto de la Sagrada Familia
Mozart|Compuso «La flauta mágica»
Beethoven|Compositor sordo de nueve sinfonías
Bach|Compositor de los conciertos de Brandeburgo
Vivaldi|Compuso «Las cuatro estaciones»
Verdi|Compuso «Aida»
Chopin|Compositor polaco de nocturnos
Newton|Formuló la ley de la gravedad
Einstein|Formuló la teoría de la relatividad
Darwin|Explicó la evolución de las especies
Galileo|Defendió que la Tierra se mueve
Edison|Patentó la bombilla
Fleming|Descubrió la penicilina
Colón|Llegó a América en 1492
Napoleón|Emperador derrotado en Waterloo
Cleopatra|Última reina de Egipto
Nerón|Emperador al que acusan de quemar Roma
Alejandro|Rey macedonio llamado Magno
Zeus|Dios supremo griego
Afrodita|Diosa griega del amor
Poseidón|Dios griego del mar
Hércules|Héroe de los doce trabajos
Aquiles|Héroe vulnerable por el talón
Ulises|Héroe que tardó diez años en volver a Ítaca
Minotauro|Vivía en el laberinto de Creta
Pegaso|Caballo alado
Sirena|Mitad mujer y mitad pez
Centauro|Mitad hombre y mitad caballo
Cíclope|Gigante de un solo ojo
Mercurio|Planeta más cercano al Sol
Venus|Planeta llamado lucero del alba
Marte|El planeta rojo
Júpiter|El planeta más grande
Saturno|El planeta de los anillos
Urano|Séptimo planeta
Neptuno|El planeta más lejano
Plutón|Dejó de ser planeta en 2006
Galaxia|La Vía Láctea es una
Eclipse|Cuando un astro tapa a otro
Satélite|Gira alrededor de un planeta
Oxígeno|Gas imprescindible para respirar
Hidrógeno|Primer elemento de la tabla periódica
Helio|Gas que hace flotar los globos
Átomo|Tiene núcleo y electrones
Célula|Unidad básica de los seres vivos
Neurona|Transmite impulsos en el cerebro
Arteria|Lleva sangre desde el corazón
Pulmón|Órgano con el que respiramos
Riñón|Órgano que filtra la sangre
Hígado|Órgano que produce la bilis
Estómago|Órgano que digiere la comida
Esqueleto|Conjunto de los huesos
Fémur|El hueso más largo
Vértebra|Hueso de la columna
Vacuna|Previene enfermedades con un pinchazo
Virus|Microbio que causa la gripe
Fósil|Resto petrificado de un ser antiguo
Mamut|Elefante peludo extinguido
Diamante|La piedra preciosa más dura
Rubí|Piedra preciosa roja
Esmeralda|Piedra preciosa verde
Zafiro|Piedra preciosa azul
Bronce|Aleación de cobre y estaño
Acero|Aleación de hierro y carbono
Terremoto|Temblor del suelo
Huracán|Viento giratorio muy violento
Tsunami|Ola gigante causada por un seísmo
Glaciar|Masa de hielo que avanza despacio
Península|Tierra rodeada de mar por todas partes menos una
Ecuador|Línea que divide la Tierra en dos hemisferios
Tenis|Deporte de Wimbledon
Rugby|Deporte del balón ovalado
Hockey|Deporte de sticks
Esgrima|Deporte de florete y sable
Judo|Arte marcial con cinturones y tatami
Ajedrez|Juego de reyes, damas y peones
Dominó|Juego de fichas con puntos
Póquer|Juego de cartas con faroles y escaleras
Maratón|Carrera de 42 kilómetros
Árbitro|Dirige el partido y saca tarjetas
Portería|En ella se meten los goles
Flamenco|Arte de cante, toque y baile
Tango|Baile de Buenos Aires
Vals|Baile en compás de tres por cuatro
Samba|Baile de Río
Ópera|Teatro cantado
Orquesta|Conjunto de músicos con director
Saxofón|Instrumento muy usado en el jazz
Arpa|Instrumento de cuerdas verticales
Acordeón|Instrumento con fuelle
Batería|Bombo, caja y platillos
Partitura|Donde se escriben las notas
Novela|Relato largo en prosa
Poema|Se escribe en versos
Soneto|Catorce versos endecasílabos
Metáfora|Figura que identifica dos cosas parecidas
Adjetivo|Palabra que califica al nombre
Verbo|Palabra que expresa acción
Sinónimo|Palabra de igual significado
Gazpacho|Sopa fría de tomate
Paella|Arroz valenciano
Croqueta|Se reboza y lleva bechamel
Azafrán|Especia que tiñe el arroz de amarillo
Canela|Especia del arroz con leche
Pimienta|Especia picante en grano
Sushi|Plato japonés de arroz y pescado crudo
Paraguayo|Natural de Asunción
Espagueti|Pasta larga y fina
Aguacate|Fruto del guacamole
Alcachofa|Verdura de la que se come el corazón
Berenjena|Hortaliza morada
Champiñón|Hongo cultivado muy común
Salmón|Pez rosado que remonta el río
Langosta|Crustáceo de lujo sin pinzas
Mejillón|Molusco de concha negra
Camaleón|Reptil que cambia de color
Avestruz|El ave más grande
Águila|Ave rapaz de vista aguda
Hiena|Carroñera que parece reírse
Pantera|Felino negro
Gorila|El mayor de los simios
Jabalí|Cerdo salvaje
Castor|Roedor que construye presas
Nutria|Mamífero de río muy juguetón
Erizo|Animal cubierto de púas
Abogado|Defiende en los juicios
Juez|Dicta sentencia
Notario|Da fe de las escrituras
Fontanero|Arregla tuberías
Detective|Sherlock Holmes lo era
Escultor|Trabaja el mármol
Monarquía|Régimen con rey
República|Régimen con presidente
Senado|Cámara alta de las Cortes
Alcalde|Gobierna el ayuntamiento
Impuesto|Se paga a Hacienda
Hipoteca|Préstamo para comprar una casa
Factura|Detalla lo que hay que pagar
Pirámide|Tumba de faraón
Acueducto|Puente romano que lleva agua
Catedral|Iglesia con obispo
Faraón|Rey del antiguo Egipto
Gladiador|Luchaba en el Coliseo
Vikingo|Guerrero escandinavo
Samurái|Guerrero japonés
Armadura|Protegía al caballero medieval
Brújula|Señala el norte
Imprenta|Invento de Gutenberg
Teclado|Con él se escribe en el ordenador
Internet|La red de redes
Tatuaje|Dibujo permanente en la piel
Carnaval|Fiesta de disfraces antes de la cuaresma
Kiwi|Fruta verde y ave neozelandesa
Karaoke|Cantar siguiendo la letra en pantalla
Kimono|Traje tradicional japonés
Koala|Marsupial que come eucalipto
Kayak|Piragua cerrada de los esquimales
Webcam|Cámara para videollamadas
Sándwich|Emparedado de pan de molde
Whisky|Licor escocés de malta
Kilo|Mil gramos
Taxi|Coche de alquiler con conductor
Boxeo|Deporte de guantes y cuadrilátero
Saxo|Instrumento de Charlie Parker, abreviado
Yate|Barco de recreo de lujo
Yoga|Disciplina de posturas y respiración
Zodiaco|Conjunto de doce signos
`,
        D: `
Algoritmo|Conjunto ordenado de operaciones para resolver un problema
Hipérbole|Exageración retórica
Oxímoron|Unión de dos palabras opuestas
Anáfora|Repetición al comienzo de varios versos
Epíteto|Adjetivo que subraya una cualidad propia del nombre
Pleonasmo|Redundancia expresiva, como «subir arriba»
Metonimia|Nombrar la causa por el efecto o el autor por la obra
Elegía|Poema de lamento por una muerte
Égloga|Poema pastoril
Epitafio|Inscripción en una tumba
Epílogo|Parte final de una obra
Prólogo|Texto que abre un libro
Sainete|Pieza teatral breve y popular
Entremés|Pieza cómica entre dos actos
Silogismo|Razonamiento de dos premisas y conclusión
Paradoja|Afirmación que parece contradecirse
Dogma|Principio que no admite duda
Ateísmo|Negación de la existencia de Dios
Nihilismo|Negación de todo principio o valor
Estoico|Seguidor de Zenón de Citio
Epicuro|Filósofo del placer moderado
Sócrates|Bebió la cicuta
Platón|Autor del mito de la caverna
Diógenes|Filósofo que vivía en un tonel
Descartes|Dudó de todo menos de que pensaba
Spinoza|Filósofo de la «Ética» demostrada geométricamente
Leibniz|Filósofo de las mónadas
Nietzsche|Anunció la muerte de Dios
Hegel|Filósofo de la dialéctica del espíritu
Kant|Autor de la «Crítica de la razón pura»
Séneca|Filósofo cordobés, maestro de Nerón
Erasmo|Humanista de Róterdam
Voltaire|Autor de «Cándido»
Montaigne|Padre del ensayo
Moliere|Autor de «Tartufo»
Racine|Autor de «Fedra»
Stendhal|Autor de «Rojo y negro»
Flaubert|Autor de «Madame Bovary»
Balzac|Autor de «La comedia humana»
Proust|Buscó el tiempo perdido
Rimbaud|Poeta de «Una temporada en el infierno»
Goethe|Autor de «Fausto»
Schiller|Autor de la «Oda a la alegría»
Brecht|Dramaturgo de «Madre Coraje»
Ibsen|Autor de «Casa de muñecas»
Chéjov|Autor de «La gaviota»
Gógol|Autor de «Almas muertas»
Pushkin|Poeta de «Eugenio Oneguin»
Faulkner|Autor de «El ruido y la furia»
Steinbeck|Autor de «Las uvas de la ira»
Joyce|Autor de «Finnegans Wake»
Beckett|Dramaturgo que esperaba a Godot
Calvino|Autor de «El barón rampante»
Pessoa|Poeta portugués de los heterónimos
Saramago|Autor de «Ensayo sobre la ceguera»
Cortázar|Autor de «Rayuela»
Onetti|Uruguayo que imaginó Santa María
Rulfo|Autor de «Pedro Páramo»
Vallejo|Poeta peruano de «Trilce»
Galdós|Autor de «Fortunata y Jacinta»
Clarín|Autor de «La Regenta»
Baroja|Autor de «Zalacaín el aventurero»
Azorín|Seudónimo de José Martínez Ruiz
Unamuno|Autor de «Niebla»
Garcilaso|Poeta toledano de «Salicio y Nemoroso»
Boscán|Introdujo el endecasílabo italiano en España
Calderón|Autor de «El alcalde de Zalamea»
Gracián|Autor de «El Criticón»
Cadalso|Autor de las «Cartas marruecas»
Zurbarán|Pintor extremeño de monjes
Ribera|Pintor llamado el Españoleto
Murillo|Pintor sevillano de Inmaculadas
Sorolla|Pintor valenciano de la luz y las playas
Tàpies|Informalista catalán de muros y cruces
Chillida|Escultor de «El peine del viento»
Vermeer|Pintor de «La lechera»
Durero|Grabador de «Melancolía I»
El Bosco|Pintor de «El carro de heno»
Brueghel|Pintor flamenco de «La torre de Babel»
Tiziano|Pintó a Carlos V en Mühlberg
Donatello|Escultor del «Gattamelata»
Bernini|Autor de la columnata de San Pedro
Rodin|Escultor de «El beso»
Klimt|Pintor vienés del oro
Munch|Pintó un grito
Magritte|Pintó una pipa que no es una pipa
Kandinsky|Pionero de la pintura abstracta
Mondrian|Rectas negras y colores primarios
Pollock|Pintaba salpicando el lienzo
Hopper|Pintor de «Noctámbulos»
Duchamp|Firmó un urinario
Bauhaus|Escuela de Walter Gropius
Wagner|Compositor de «Parsifal»
Puccini|Compositor de «Tosca»
Rossini|Compositor de «La Cenerentola»
Schubert|Compositor de «La trucha»
Mahler|Compuso la «Sinfonía de los mil»
Debussy|Compositor de «El mar»
Ravel|Compositor del «Bolero»
Falla|Compositor de «El amor brujo»
Albéniz|Compositor de la suite «Iberia»
Granados|Compositor de «Goyescas»
Fuga|Forma contrapuntística que dominó Bach
Adagio|Movimiento musical lento
Pizzicato|Pellizcar las cuerdas en vez de frotarlas
Contralto|Voz femenina más grave
Barítono|Voz entre tenor y bajo
Arpegio|Notas de un acorde tocadas una tras otra
Isótopo|Átomo con distinto número de neutrones
Entropía|Medida del desorden de un sistema
Catálisis|Aceleración de una reacción química
Neutrino|Partícula casi sin masa y sin carga
Protón|Partícula de carga positiva
Quark|Partícula de sabores y colores
Bosón|El de Higgs se detectó en 2012
Fotón|Partícula de la luz
Wolframio|Metal que descubrieron los Elhuyar
Vanadio|Elemento descubierto por Andrés Manuel del Río
Tungsteno|Otro nombre del metal de símbolo W
Paladio|Metal de símbolo Pd
Bismuto|Elemento de símbolo Bi
Criptón|Gas noble de símbolo Kr
Argón|Gas noble más abundante en el aire
Mitosis|División de una célula en dos iguales
Meiosis|División que produce gametos
Ribosoma|Orgánulo que fabrica proteínas
Enzima|Proteína que cataliza reacciones
Clorofila|Pigmento verde de las plantas
Estambre|Órgano masculino de la flor
Pistilo|Órgano femenino de la flor
Micelio|Conjunto de hifas de un hongo
Trilobite|Artrópodo fósil del Paleozoico
Ammonites|Molusco fósil en espiral
Jurásico|Periodo entre el Triásico y el Cretácico
Holoceno|Época geológica actual
Basalto|Roca volcánica negra
Obsidiana|Vidrio volcánico
Cinabrio|Mineral del que sale el mercurio
Galena|Mineral del que se saca el plomo
Estrato|Capa de roca sedimentaria
Cirro|Nube alta en forma de filamentos
Nimbo|Nube baja y gris que trae agua
Isobara|Une puntos de igual presión
Solsticio|Día más largo o más corto del año
Perihelio|Punto de la órbita más próximo al Sol
Cuásar|Núcleo galáctico muy luminoso y lejano
Púlsar|Estrella de neutrones que gira
Kepler|Descubrió que las órbitas son elípticas
Copérnico|Puso el Sol en el centro
Hipatia|Matemática de Alejandría
Euclides|Autor de los «Elementos»
Tales|Filósofo de Mileto con teorema propio
Euler|Resolvió el problema de los puentes de Königsberg
Gauss|La campana lleva su nombre
Fermat|Dejó su último teorema en un margen
Gödel|Demostró la incompletitud
Turing|Descifró Enigma
Mendel|Fraile de los guisantes
Lamarck|Defendió la herencia de lo adquirido
Pasteur|Refutó la generación espontánea
Lavoisier|Químico guillotinado en 1794
Bohr|Físico danés de un modelo atómico
Planck|Padre de la teoría cuántica
Aníbal|Cruzó los Alpes con elefantes
Escipión|Venció en Zama
Viriato|Caudillo lusitano
Trajano|Emperador nacido en Itálica
Adriano|Emperador del muro en Britania
Calígula|Quiso hacer cónsul a su caballo
Espartaco|Esclavo que se rebeló contra Roma
Leónidas|Cayó en las Termópilas
Pericles|Gobernó Atenas en su siglo de oro
Solimán|Sultán llamado el Magnífico
Saladino|Reconquistó Jerusalén a los cruzados
Almanzor|Caudillo de Al-Ándalus que saqueó Santiago
Boabdil|Último rey de Granada
Olivares|Conde-duque, valido de Felipe IV
Godoy|El Príncipe de la Paz
Garibaldi|Mandó a los camisas rojas
Bismarck|El canciller de hierro
Rasputín|Monje que influyó en los zares
Trotski|Asesinado en México con un piolet
Lepanto|Batalla donde fue herido Cervantes
Rocroi|Derrota de los tercios en 1643
Bailén|Primera gran derrota de Napoleón en España
Cartago|Rival de Roma en las guerras púnicas
Tartessos|Reino de Argantonio
Numancia|Ciudad celtíbera que resistió a Roma
Nínive|Capital asiria
Petra|Ciudad nabatea tallada en la roca
Palmira|Ciudad siria de la reina Zenobia
Bizancio|Imperio de Justiniano
Zigurat|Torre escalonada mesopotámica
Dolmen|Losa sobre piedras verticales
Menhir|Piedra clavada en vertical
Hoplita|Soldado griego de infantería pesada
Mausoleo|Tumba monumental, por un rey de Halicarnaso
Capitel|Remate superior de la columna
Friso|Banda decorada entre arquitrabe y cornisa
Gárgola|Desagüe con forma de monstruo
Arbotante|Arco exterior del gótico
Ábside|Cabecera semicircular del templo
Crucero|Espacio donde se cortan las naves
Atrio|Patio de entrada de una casa romana
Cariátide|Columna con forma de mujer
Prometeo|Robó el fuego a los dioses
Sísifo|Condenado a subir una roca eternamente
Tántalo|Condenado a no alcanzar el agua ni la fruta
Perséfone|Raptada por Hades
Orfeo|Bajó al inframundo por Eurídice
Narciso|Se enamoró de su reflejo
Casandra|Profetisa a la que nadie creía
Penélope|Tejía de día y destejía de noche
Antígona|Enterró a su hermano contra la ley
Caronte|Barquero de los muertos
Cerbero|Perro de tres cabezas
Osiris|Dios egipcio de los muertos
Anubis|Dios egipcio con cabeza de chacal
Ragnarok|Fin del mundo en la mitología nórdica
Valhalla|Salón de Odín para los guerreros caídos
Valquiria|Elegía a los caídos en combate
Quimera|Monstruo de león, cabra y dragón
Kremlin|Fortaleza a orillas del Moscova
Kosovo|Su capital es Pristina
Kuwait|Emirato invadido por Irak en 1990
Bután|Reino que mide la felicidad nacional
Malawi|País africano con capital en Lilongüe
Botsuana|País africano con capital en Gaborone
Surinam|País sudamericano de habla neerlandesa
Vanuatu|Archipiélago de la Melanesia con capital en Port Vila
Tashkent|Capital de Uzbekistán
Helsinki|Capital de Finlandia
Reikiavik|Capital de Islandia
Yakarta|La mayor ciudad de la isla de Java
Welles|Dirigió «Ciudadano Kane»
Kubrick|Dirigió «Barry Lyndon»
Hitchcock|Dirigió «Vértigo»
Buñuel|Dirigió «El ángel exterminador»
Fellini|Dirigió «Amarcord»
Bergman|Dirigió «El séptimo sello»
Kurosawa|Dirigió «Rashomon»
Truffaut|Dirigió «Los cuatrocientos golpes»
Tarkovski|Dirigió «Solaris» y «Stalker»
Berlanga|Dirigió «Plácido»
Erice|Dirigió «El sur»
Murnau|Dirigió «Nosferatu»
Ubicuo|Que está en todas partes a la vez
Efímero|Que dura muy poco
Inefable|Que no se puede expresar con palabras
Prolijo|Demasiado largo y detallado
Lacónico|Que habla con pocas palabras
Acérrimo|Muy firme en su postura
Ecléctico|Que combina estilos distintos
Ínclito|Ilustre, renombrado
Taciturno|Callado y melancólico
Diatriba|Discurso violento contra alguien
Ósculo|Beso, en lenguaje culto
Óbice|Obstáculo, impedimento
Ápice|Punta o parte pequeñísima
`
    };

    const norm = (s) => String(s).toUpperCase().replace(/Ñ/g, '\u0001').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u0001/g, 'Ñ').replace(/[^A-ZÑ]/g, '');
    const lines = (t) => t.trim().split('\n').map(l => l.split('|'));
    const phrases = {}, words = {};
    for (const lv of ['F', 'M', 'D']) {
        phrases[lv] = lines(PHRASES[lv]).map(([theme, text, clue], i) => ({ id: lv + i, lv, theme, text, clue, key: norm(text) }));
        words[lv] = lines(WORDS[lv]).map(([label, clue]) => ({ w: norm(label), label, clue }));
    }
    Nexus.games.crosswordBank = { phrases, words, norm };
})();
export const crosswordBank = Nexus.games.crosswordBank;
