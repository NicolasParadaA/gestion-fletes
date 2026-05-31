import { db, auth } from './firebase-config.js';
import {
    collection,
    addDoc,
    getDocs,
    deleteDoc,
    doc,
    updateDoc,
    getDoc,
    orderBy,
    query
} from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';
import {
    signInWithEmailAndPassword,
    signOut,
    onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js';


const fletesCollection = collection(db, 'fletes');
const fleteForm = document.getElementById('fleteForm');
const fletesBody = document.getElementById('fletesBody');
const totalInfo = document.getElementById('totalInfo');
const resultadosInfo = document.getElementById('resultadosInfo');
const formTitle = document.querySelector('.form-section h2');
const submitBtn = document.getElementById('btnSubmitFlete');

// Elementos de autenticación
const loginScreen = document.getElementById('loginScreen');
const appContent = document.getElementById('appContent');
const loginForm = document.getElementById('loginForm');
const loginError = document.getElementById('loginError');
const btnLogout = document.getElementById('btnLogout');

// Verificar estado de autenticación
onAuthStateChanged(auth, (user) => {
    if (user) {
        // Usuario autenticado - mostrar app
        loginScreen.style.display = 'none';
        appContent.classList.remove('app-hidden');
        btnLogout.classList.remove('app-hidden');
        cargarFletes();
    } else {
        // No autenticado - mostrar login
        loginScreen.style.display = 'flex';
        appContent.classList.add('app-hidden');
        btnLogout.classList.add('app-hidden');
    }
});


// Login
loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('loginPassword').value;
    loginError.textContent = '';

    try {
        await signInWithEmailAndPassword(auth, email, password);
    } catch (error) {
        switch (error.code) {
            case 'auth/invalid-credential':
            case 'auth/wrong-password':
            case 'auth/user-not-found':
                loginError.textContent = '❌ Email o contraseña incorrectos';
                break;
            case 'auth/too-many-requests':
                loginError.textContent = '❌ Demasiados intentos. Espera unos minutos';
                break;
            default:
                loginError.textContent = '❌ Error al iniciar sesión';
        }
    }
});

// Logout
btnLogout.addEventListener('click', async () => {
    const result = await Swal.fire({
        title: '¿Cerrar sesión?',
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: '#e74c3c',
        confirmButtonText: 'Sí, cerrar sesión',
        cancelButtonText: 'Cancelar'
    });

    if (result.isConfirmed) {
        await signOut(auth);
    }
});


// Filtros
const filtroMes = document.getElementById('filtroMes');
const filtroAnio = document.getElementById('filtroAnio');
const busqueda = document.getElementById('busqueda');
const filtroEstado = document.getElementById('filtroEstado');
const btnAplicarFiltros = document.getElementById('btnAplicarFiltros');
const btnLimpiarFiltros = document.getElementById('btnLimpiarFiltros');
const btnToggleOrden = document.getElementById('btnToggleOrden');

let modoEdicion = false;
let ordenAscendente = true; // true = antiguos arriba; false = recientes arriba

// ============ ESTADO DEL BOTÓN SUBMIT ============
function setSubmitButtonState(isLoading) {
    submitBtn.disabled = isLoading;
    if (isLoading) {
        submitBtn.innerHTML = modoEdicion
            ? '⏳ Actualizando...'
            : '⏳ Guardando...';
        submitBtn.style.opacity = '0.7';
        submitBtn.style.cursor = 'not-allowed';
    } else {
        submitBtn.innerHTML = modoEdicion ? 'Actualizar Flete' : 'Registrar Flete';
        submitBtn.style.opacity = '1';
        submitBtn.style.cursor = 'pointer';
        submitBtn.style.background = modoEdicion
            ? 'linear-gradient(135deg, #f39c12 0%, #e74c3c 100%)'
            : 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)';
    }
}

// ============ AUTOCOMPLETADO ============

// Construir base de datos de clientes y corredores desde fletes existentes
function obtenerClientesUnicos() {
    const clientesMap = new Map();

    todosLosFletes.forEach(flete => {
        if (flete.nombre && flete.nombre !== 'Sin nombre') {
            // Usar nombre como clave, guardar datos asociados
            if (!clientesMap.has(flete.nombre)) {
                clientesMap.set(flete.nombre, {
                    nombre: flete.nombre,
                    agricultor: flete.agricultor || '',
                    telefonoAgricultor: flete.telefonoAgricultor || ''
                });
            } else {
                // Si ya existe, actualizar con datos más recientes si están vacíos
                const existente = clientesMap.get(flete.nombre);
                if (!existente.agricultor && flete.agricultor) {
                    existente.agricultor = flete.agricultor;
                }
                if (!existente.telefonoAgricultor && flete.telefonoAgricultor) {
                    existente.telefonoAgricultor = flete.telefonoAgricultor;
                }
            }
        }
    });

    return Array.from(clientesMap.values())
        .sort((a, b) => a.nombre.localeCompare(b.nombre));
}

function obtenerCorredoresUnicos() {
    const corredoresMap = new Map();

    todosLosFletes.forEach(flete => {
        if (flete.corredor) {
            if (!corredoresMap.has(flete.corredor)) {
                corredoresMap.set(flete.corredor, {
                    corredor: flete.corredor,
                    telefonoCorredor: flete.telefonoCorredor || ''
                });
            } else {
                const existente = corredoresMap.get(flete.corredor);
                if (!existente.telefonoCorredor && flete.telefonoCorredor) {
                    existente.telefonoCorredor = flete.telefonoCorredor;
                }
            }
        }
    });

    return Array.from(corredoresMap.values())
        .sort((a, b) => a.corredor.localeCompare(b.corredor));
}

// Mostrar sugerencias de clientes
document.getElementById('nombre').addEventListener('input', function () {
    const texto = this.value.toLowerCase().trim();
    const lista = document.getElementById('sugerenciasCliente');

    if (texto.length < 1) {
        lista.classList.add('autocomplete-hidden');
        return;
    }

    const clientes = obtenerClientesUnicos();
    const filtrados = clientes.filter(c =>
        c.nombre.toLowerCase().includes(texto)
    );

    if (filtrados.length === 0) {
        lista.classList.add('autocomplete-hidden');
        return;
    }

    lista.innerHTML = filtrados.map(cliente => `
        <div class="autocomplete-item" 
             data-nombre="${cliente.nombre}"
             data-agricultor="${cliente.agricultor}"
             data-telefono-agricultor="${cliente.telefonoAgricultor}">
            <strong>${resaltarTexto(cliente.nombre, texto)}</strong>
            ${cliente.agricultor ? `<br><small>🌾 ${cliente.agricultor}</small>` : ''}
        </div>
    `).join('');

    lista.classList.remove('autocomplete-hidden');

    // Al hacer clic en una sugerencia
    lista.querySelectorAll('.autocomplete-item').forEach(item => {
        item.addEventListener('click', function () {
            document.getElementById('nombre').value = this.dataset.nombre;
            document.getElementById('agricultor').value = this.dataset.agricultor;
            document.getElementById('telefonoAgricultor').value = this.dataset.telefonoAgricultor;
            lista.classList.add('autocomplete-hidden');
        });
    });
});

// Mostrar sugerencias de corredores
document.getElementById('corredor').addEventListener('input', function () {
    const texto = this.value.toLowerCase().trim();
    const lista = document.getElementById('sugerenciasCorredor');

    if (texto.length < 1) {
        lista.classList.add('autocomplete-hidden');
        return;
    }

    const corredores = obtenerCorredoresUnicos();
    const filtrados = corredores.filter(c =>
        c.corredor.toLowerCase().includes(texto)
    );

    if (filtrados.length === 0) {
        lista.classList.add('autocomplete-hidden');
        return;
    }

    lista.innerHTML = filtrados.map(corredor => `
        <div class="autocomplete-item"
             data-corredor="${corredor.corredor}"
             data-telefono-corredor="${corredor.telefonoCorredor}">
            <strong>${resaltarTexto(corredor.corredor, texto)}</strong>
            ${corredor.telefonoCorredor ? `<br><small>📞 ${corredor.telefonoCorredor}</small>` : ''}
        </div>
    `).join('');

    lista.classList.remove('autocomplete-hidden');

    // Al hacer clic en una sugerencia
    lista.querySelectorAll('.autocomplete-item').forEach(item => {
        item.addEventListener('click', function () {
            document.getElementById('corredor').value = this.dataset.corredor;
            document.getElementById('telefonoCorredor').value = this.dataset.telefonoCorredor;
            lista.classList.add('autocomplete-hidden');
        });
    });
});

// Resaltar texto buscado en la sugerencia
function resaltarTexto(texto, busqueda) {
    const regex = new RegExp(`(${busqueda})`, 'gi');
    return texto.replace(regex, '<mark>$1</mark>');
}

// Cerrar listas al hacer clic fuera
document.addEventListener('click', function (e) {
    if (!e.target.closest('.autocomplete-wrapper')) {
        document.querySelectorAll('.autocomplete-list')
            .forEach(lista => lista.classList.add('autocomplete-hidden'));
    }
});

let fleteEditandoId = null;
// Cálculo automático de Precio Neto
document.getElementById('kilos').addEventListener('input', calcularPrecioNeto);
document.getElementById('precioKilo').addEventListener('input', calcularPrecioNeto);

function calcularPrecioNeto() {
    const kilos = Number(document.getElementById('kilos').value) || 0;
    const precioKilo = Number(document.getElementById('precioKilo').value) || 0;
    const precioNeto = kilos * precioKilo;
    document.getElementById('precioNeto').value = precioNeto;
}

let todosLosFletes = []; // Guardar todos los fletes para filtrar

// Todos los filtros se aplican automáticamente al cambiar
filtroMes.addEventListener('change', () => aplicarFiltros());
filtroAnio.addEventListener('change', () => aplicarFiltros());
filtroEstado.addEventListener('change', () => aplicarFiltros());
busqueda.addEventListener('input', () => aplicarFiltros());


// Limpiar filtros
btnLimpiarFiltros.addEventListener('click', () => {
    filtroMes.value = '';
    filtroAnio.value = '';
    busqueda.value = '';
    filtroEstado.value = '';
    aplicarFiltros();
});

// Toggle de orden: antiguos primero / recientes primero
function actualizarTextoBotonOrden() {
    btnToggleOrden.textContent = ordenAscendente
        ? '⬆️ Antiguos primero'
        : '⬇️ Recientes primero';
}

btnToggleOrden.addEventListener('click', () => {
    ordenAscendente = !ordenAscendente;
    actualizarTextoBotonOrden();
    aplicarFiltros();
});

// Buscar mientras escribe
busqueda.addEventListener('input', () => {
    aplicarFiltros();
});

// Agregar o actualizar flete
fleteForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    setSubmitButtonState(true);

    const precioNeto = Number(document.getElementById('precioNeto').value) || 0;
    const iva = Math.round(precioNeto * 0.19);
    const total = precioNeto + iva;

    const datosFletes = {
        fecha: document.getElementById('fecha').value,
        nombre: document.getElementById('nombre').value.trim() || 'Sin nombre',
        guia: document.getElementById('guia').value.trim() || 'S/N',
        fechaEntrega: document.getElementById('fechaEntrega').value || '',
        contacto: document.getElementById('contacto').value.trim() || '',
        corredor: document.getElementById('corredor').value.trim() || '',
        telefonoCorredor: document.getElementById('telefonoCorredor').value.trim() || '',
        agricultor: document.getElementById('agricultor').value.trim() || '',
        telefonoAgricultor: document.getElementById('telefonoAgricultor').value.trim() || '',
        lugarInicio: document.getElementById('lugarInicio').value.trim() || '',
        lugarDestino: document.getElementById('lugarDestino').value.trim() || '',
        producto: document.getElementById('producto').value.trim() || '',
        kilos: Number(document.getElementById('kilos').value) || 0,
        precioKilo: Number(document.getElementById('precioKilo').value) || 0,
        precioNeto: precioNeto,
        iva: iva,
        total: total,
        viatico: Number(document.getElementById('viatico').value) || 0,
        gastosGenerales: document.getElementById('gastosGenerales').value.trim() || '',
        montoGastosGenerales: Number(document.getElementById('montoGastosGenerales').value) || 0,
        gastoPetroleo: Number(document.getElementById('gastoPetroleo').value) || 0,
        gastoPeaje: Number(document.getElementById('gastoPeaje').value) || 0,
        numeroFactura: document.getElementById('numeroFactura').value.trim() || '',
        estadoFlete: document.getElementById('estadoFlete').value
    };

    try {
        if (modoEdicion) {
            await updateDoc(doc(db, 'fletes', fleteEditandoId), datosFletes);
            cancelarEdicion();
            await Swal.fire({
                icon: 'success',
                title: 'Éxito',
                text: 'Flete actualizado exitosamente',
                timer: 2000,
                showConfirmButton: false
            });
        } else {
            datosFletes.timestamp = new Date().toISOString();
            await addDoc(fletesCollection, datosFletes);
            await Swal.fire({
                icon: 'success',
                title: 'Éxito',
                text: 'Flete registrado exitosamente',
                timer: 2000,
                showConfirmButton: false
            });
        }

        fleteForm.reset();
        cargarFletes();
    } catch (error) {
        console.error('Error:', error);
        await Swal.fire({
            icon: 'error',
            title: 'Error',
            text: 'Error al procesar el flete'
        });
    } finally {
        setSubmitButtonState(false);
    }
});



// Cargar todos los fletes desde Firestore
async function cargarFletes() {
    try {
        const q = query(fletesCollection, orderBy('fecha', 'desc'));
        const querySnapshot = await getDocs(q);

        todosLosFletes = [];
        querySnapshot.forEach((documento) => {
            todosLosFletes.push({
                id: documento.id,
                ...documento.data()
            });
        });

        aplicarFiltros();
    } catch (error) {
        console.error('Error al cargar fletes:', error);
    }
}

// Aplicar filtros y mostrar resultados
function aplicarFiltros() {
    const mesFiltro = filtroMes.value;
    const anioFiltro = filtroAnio.value;
    const textoBusqueda = busqueda.value.toLowerCase().trim();
    const estadoFiltro = filtroEstado.value;

    // Filtrar los fletes
    let fletesFiltrados = todosLosFletes.filter(flete => {
        // Filtro por mes
        if (mesFiltro && !flete.fecha.includes(`-${mesFiltro}-`)) {
            return false;
        }

        // Filtro por año
        if (anioFiltro && !flete.fecha.startsWith(anioFiltro)) {
            return false;
        }

        // Filtro por búsqueda (cliente o producto)
        if (textoBusqueda) {
            const nombre = flete.nombre.toLowerCase();
            const producto = flete.producto.toLowerCase();
            if (!nombre.includes(textoBusqueda) && !producto.includes(textoBusqueda)) {
                return false;
            }
        }

        // Filtro por estado
        if (estadoFiltro && flete.estadoFlete !== estadoFiltro) {
            return false;
        }

        return true;
    });

    // Ordenar por fecha según la preferencia
    fletesFiltrados.sort((a, b) => {
        return ordenAscendente
            ? a.fecha.localeCompare(b.fecha)    // antiguos primero
            : b.fecha.localeCompare(a.fecha);   // recientes primero
    });

    mostrarFletes(fletesFiltrados);
    renderizarMeses();
}

// Mostrar fletes en la tabla
function mostrarFletes(fletes) {
    fletesBody.innerHTML = '';

    let totalFletes = 0;
    let totalIVA = 0;
    let totalConIVA = 0;
    let totalViatico = 0;
    let totalGastosGenerales = 0;
    let totalPetroleo = 0;
    let totalPeaje = 0;
    let numeroFila = 1; // Contador para numerar filas

    fletes.forEach((flete) => {
        totalFletes += flete.precioNeto;
        totalIVA += flete.iva;
        totalConIVA += flete.total;
        totalViatico += flete.viatico;
        totalGastosGenerales += flete.montoGastosGenerales;
        totalPetroleo += flete.gastoPetroleo;
        totalPeaje += flete.gastoPeaje;

        const estadoBadge = flete.estadoFlete === 'completado'
            ? '<span class="badge badge-success">✓ Completado</span>'
            : '<span class="badge badge-pending">⏳ Pendiente</span>';

        // Badge de factura
        const facturaBadge = flete.numeroFactura && flete.numeroFactura.trim() !== ''
            ? '<span class="badge badge-generado">✓ Generado</span>'
            : '<span class="badge badge-no-generado">✗ No generado</span>';

        const row = `
            <tr>
                <td><strong>${numeroFila}</strong></td>
                <td>${formatearFecha(flete.fecha)}</td>
                <td>${flete.nombre || '-'}</td>
                <td>${flete.guia || '-'}</td>
                <td><small>${flete.lugarInicio || '-'} → ${flete.lugarDestino || '-'}</small></td>
                <td>${flete.producto || '-'}</td>
                <td>${flete.kilos > 0 ? formatearNumero(flete.kilos) : '-'}</td>
                <td>${flete.precioNeto > 0 ? formatearPeso(flete.precioNeto) : '-'}</td>
                <td>${flete.iva > 0 ? formatearPeso(flete.iva) : '-'}</td>
                <td><strong>${flete.total > 0 ? formatearPeso(flete.total) : '-'}</strong></td>
                <td>${facturaBadge}</td>
                <td><strong>${flete.numeroFactura || '-'}</strong></td>
                <td>${estadoBadge}</td>
                <td class="acciones">
                    <button class="btn-edit" onclick="editarFlete('${flete.id}')">✏️</button>
                    <button class="btn-delete" onclick="eliminarFlete('${flete.id}')">🗑️</button>
                </td>
            </tr>
        `;
        fletesBody.innerHTML += row;
        numeroFila++; // Incrementar el contador
    });

    // Mostrar info de resultados
    const totalRegistros = todosLosFletes.length;
    const registrosFiltrados = fletes.length;

    if (registrosFiltrados < totalRegistros) {
        resultadosInfo.innerHTML = `Mostrando <strong>${registrosFiltrados}</strong> de <strong>${totalRegistros}</strong> fletes`;
    } else {
        resultadosInfo.innerHTML = `Mostrando <strong>${totalRegistros}</strong> fletes`;
    }

    // Calcular utilidad
    const totalGastos = totalViatico + totalGastosGenerales + totalPetroleo + totalPeaje;
    const utilidad = totalFletes - totalGastos;

    // Mostrar totales
    totalInfo.innerHTML = `
        <div class="totales">
            <div class="total-item">
                <span>Total Fletes (Neto):</span>
                <strong>${formatearPeso(totalFletes)}</strong>
            </div>
            <div class="total-item">
                <span>Total IVA:</span>
                <strong>${formatearPeso(totalIVA)}</strong>
            </div>
            <div class="total-item">
                <span>Total con IVA:</span>
                <strong>${formatearPeso(totalConIVA)}</strong>
            </div>
            <div class="total-item">
                <span>Viáticos:</span>
                <strong>${formatearPeso(totalViatico)}</strong>
            </div>
            <div class="total-item">
                <span>Gastos Generales:</span>
                <strong>${formatearPeso(totalGastosGenerales)}</strong>
            </div>
            <div class="total-item">
                <span>Gasto Petróleo:</span>
                <strong>${formatearPeso(totalPetroleo)}</strong>
            </div>
            <div class="total-item">
                <span>Gasto Peaje:</span>
                <strong>${formatearPeso(totalPeaje)}</strong>
            </div>
            <div class="total-item utilidad">
                <span>💰 Utilidad:</span>
                <strong>${formatearPeso(utilidad)}</strong>
            </div>
        </div>
    `;
}


// Editar flete
window.editarFlete = async (id) => {
    try {
        const docRef = doc(db, 'fletes', id);
        const docSnap = await getDoc(docRef);

        if (docSnap.exists()) {
            const flete = docSnap.data();

            document.getElementById('fecha').value = flete.fecha;
            document.getElementById('nombre').value = flete.nombre === 'Sin nombre' ? '' : flete.nombre;
            document.getElementById('guia').value = flete.guia === 'S/N' ? '' : flete.guia;
            document.getElementById('fechaEntrega').value = flete.fechaEntrega || '';
            document.getElementById('contacto').value = flete.contacto || '';
            document.getElementById('corredor').value = flete.corredor || '';
            document.getElementById('telefonoCorredor').value = flete.telefonoCorredor || '';
            document.getElementById('agricultor').value = flete.agricultor || '';
            document.getElementById('telefonoAgricultor').value = flete.telefonoAgricultor || '';
            document.getElementById('lugarInicio').value = flete.lugarInicio;
            document.getElementById('lugarDestino').value = flete.lugarDestino;
            document.getElementById('producto').value = flete.producto;
            document.getElementById('kilos').value = flete.kilos;
            document.getElementById('precioKilo').value = flete.precioKilo;
            document.getElementById('precioNeto').value = flete.precioNeto;
            document.getElementById('viatico').value = flete.viatico;
            document.getElementById('gastosGenerales').value = flete.gastosGenerales;
            document.getElementById('montoGastosGenerales').value = flete.montoGastosGenerales;
            document.getElementById('gastoPetroleo').value = flete.gastoPetroleo;
            document.getElementById('gastoPeaje').value = flete.gastoPeaje;
            document.getElementById('numeroFactura').value = flete.numeroFactura;
            document.getElementById('estadoFlete').value = flete.estadoFlete;

            modoEdicion = true;
            fleteEditandoId = id;
            formTitle.textContent = '✏️ Editar Flete';
            submitBtn.textContent = 'Actualizar Flete';
            submitBtn.style.background = 'linear-gradient(135deg, #f39c12 0%, #e74c3c 100%)';

            // Crear botón cancelar si no existe
            let btnCancelar = document.getElementById('btnCancelar');
            if (!btnCancelar) {
                btnCancelar = document.createElement('button');
                btnCancelar.id = 'btnCancelar';
                btnCancelar.type = 'button';
                btnCancelar.className = 'btn-cancelar';
                btnCancelar.textContent = 'Cancelar Edición';
                btnCancelar.onclick = cancelarEdicion;
                submitBtn.parentNode.appendChild(btnCancelar);
            }

            document.querySelector('.form-section').scrollIntoView({ behavior: 'smooth' });
        }
    } catch (error) {
        console.error('Error al cargar flete:', error);
        Swal.fire({
            icon: 'error',
            title: 'Error',
            text: 'Error al cargar los datos del flete'
        });
    }
};



// Cancelar edición
function cancelarEdicion() {
    modoEdicion = false;
    fleteEditandoId = null;
    formTitle.textContent = 'Registrar Nuevo Flete';
    submitBtn.textContent = 'Registrar Flete';
    submitBtn.style.background = 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)';
    fleteForm.reset();
    document.getElementById('precioNeto').value = '';

    const btnCancelar = document.getElementById('btnCancelar');
    if (btnCancelar) btnCancelar.remove();

    // Cerrar listas de autocompletado
    document.querySelectorAll('.autocomplete-list')
        .forEach(lista => lista.classList.add('autocomplete-hidden'));
}


// Eliminar flete
window.eliminarFlete = async (id) => {
    const result = await Swal.fire({
        title: '¿Estás seguro?',
        text: 'Esta acción no se puede deshacer',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#e74c3c',
        confirmButtonText: 'Sí, eliminar',
        cancelButtonText: 'Cancelar'
    });

    if (!result.isConfirmed) return;

    try {
        await deleteDoc(doc(db, 'fletes', id));
        cargarFletes();
        Swal.fire({
            icon: 'success',
            title: 'Eliminado',
            text: 'Flete eliminado correctamente',
            timer: 2000,
            showConfirmButton: false
        });
    } catch (error) {
        console.error('Error al eliminar:', error);
        Swal.fire({
            icon: 'error',
            title: 'Error',
            text: 'Error al eliminar el flete'
        });
    }
};

function formatearFecha(fecha) {
    if (!fecha) return '-';
    const date = new Date(fecha + 'T00:00:00');
    return date.toLocaleDateString('es-CL');
}

function formatearPeso(valor) {
    return new Intl.NumberFormat('es-CL', {
        style: 'currency',
        currency: 'CLP'
    }).format(valor);
}

function formatearNumero(valor) {
    return new Intl.NumberFormat('es-CL').format(valor);
}

// Cargar fletes y aplicar filtro del mes actual automáticamente
cargarFletes().then(() => {
    // Obtener fecha actual
    const fechaActual = new Date();
    const mesActual = String(fechaActual.getMonth() + 1).padStart(2, '0'); // 01-12
    const anioActual = String(fechaActual.getFullYear()); // 2026

    // Establecer valores en los filtros
    filtroMes.value = mesActual;
    filtroAnio.value = anioActual;

    // Aplicar filtros automáticamente
    aplicarFiltros();

    // Inicializar texto del botón de orden
    actualizarTextoBotonOrden();

    console.log(`✅ Filtro aplicado: ${mesActual}/${anioActual}`);
});


// Exportar a Excel
document.getElementById('btnExportarExcel').addEventListener('click', () => {
    if (todosLosFletes.length === 0) {
        Swal.fire({
            icon: 'warning',
            title: 'Sin datos',
            text: 'No hay datos para exportar'
        });
        return;
    }

    // Determinar qué fletes exportar (filtrados o todos)
    const mesFiltro = filtroMes.value;
    const anioFiltro = filtroAnio.value;
    const textoBusqueda = busqueda.value.toLowerCase().trim();
    const estadoFiltro = filtroEstado.value;

    let fletesParaExportar = todosLosFletes;

    // Si hay filtros activos, exportar solo los filtrados
    if (mesFiltro || anioFiltro || textoBusqueda || estadoFiltro) {
        fletesParaExportar = todosLosFletes.filter(flete => {
            if (mesFiltro && !flete.fecha.includes(`-${mesFiltro}-`)) return false;
            if (anioFiltro && !flete.fecha.startsWith(anioFiltro)) return false;
            if (textoBusqueda) {
                const nombre = flete.nombre.toLowerCase();
                const producto = flete.producto.toLowerCase();
                if (!nombre.includes(textoBusqueda) && !producto.includes(textoBusqueda)) return false;
            }
            if (estadoFiltro && flete.estadoFlete !== estadoFiltro) return false;
            return true;
        });
    }

    // Preparar datos para Excel
    const datosExcel = fletesParaExportar.map(flete => ({
        'Fecha': flete.fecha,
        'Cliente': flete.nombre,
        'Guía': flete.guia,
        'Fecha Entrega': flete.fechaEntrega || '',
        'Contacto': flete.contacto || '',
        'Corredor': flete.corredor || '',
        'Teléfono Corredor': flete.telefonoCorredor || '',
        'Agricultor': flete.agricultor || '',
        'Teléfono Agricultor': flete.telefonoAgricultor || '',
        'Lugar Inicio': flete.lugarInicio,
        'Lugar Destino': flete.lugarDestino,
        'Producto': flete.producto,
        'Kilos': flete.kilos,
        'Precio x Kilo': flete.precioKilo,
        'Precio Neto': flete.precioNeto,
        'IVA': flete.iva,
        'Total': flete.total,
        'Viático': flete.viatico,
        'Gastos Generales': flete.gastosGenerales,
        'Monto Gastos Generales': flete.montoGastosGenerales,
        'Gasto Petróleo': flete.gastoPetroleo,
        'Gasto Peaje': flete.gastoPeaje,
        'N° Factura': flete.numeroFactura,
        'Estado': flete.estadoFlete === 'completado' ? 'Completado' : 'Pendiente'
    }));


    // Calcular totales
    const totalFletes = fletesParaExportar.reduce((sum, f) => sum + f.precioNeto, 0);
    const totalIVA = fletesParaExportar.reduce((sum, f) => sum + f.iva, 0);
    const totalConIVA = fletesParaExportar.reduce((sum, f) => sum + f.total, 0);
    const totalViatico = fletesParaExportar.reduce((sum, f) => sum + f.viatico, 0);
    const totalGastosGen = fletesParaExportar.reduce((sum, f) => sum + f.montoGastosGenerales, 0);
    const totalPetroleo = fletesParaExportar.reduce((sum, f) => sum + f.gastoPetroleo, 0);
    const totalPeaje = fletesParaExportar.reduce((sum, f) => sum + f.gastoPeaje, 0);
    const utilidad = totalFletes - (totalViatico + totalGastosGen + totalPetroleo + totalPeaje);

    // Agregar fila de totales
    datosExcel.push({});
    datosExcel.push({
        'Fecha': 'TOTALES',
        'Precio Neto': totalFletes,
        'IVA': totalIVA,
        'Total': totalConIVA,
        'Viático': totalViatico,
        'Monto Gastos Generales': totalGastosGen,
        'Gasto Petróleo': totalPetroleo,
        'Gasto Peaje': totalPeaje
    });
    datosExcel.push({
        'Fecha': 'UTILIDAD',
        'Precio Neto': utilidad
    });

    // Crear libro de Excel
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(datosExcel);

    // Ajustar ancho de columnas
    ws['!cols'] = [
        { wch: 12 }, // Fecha
        { wch: 20 }, // Cliente
        { wch: 12 }, // Guía
        { wch: 12 }, // Fecha Entrega
        { wch: 25 }, // Lugar Inicio
        { wch: 25 }, // Lugar Destino
        { wch: 20 }, // Producto
        { wch: 10 }, // Kilos
        { wch: 12 }, // Precio x Kilo
        { wch: 15 }, // Precio Neto
        { wch: 12 }, // IVA
        { wch: 15 }, // Total
        { wch: 12 }, // Viático
        { wch: 25 }, // Gastos Generales
        { wch: 18 }, // Monto Gastos
        { wch: 15 }, // Gasto Petróleo
        { wch: 12 }, // Gasto Peaje
        { wch: 15 }, // N° Factura
        { wch: 12 }  // Estado
    ];

    XLSX.utils.book_append_sheet(wb, ws, 'Fletes');

    // Generar nombre de archivo con fecha
    const nombreArchivo = `fletes_${new Date().toISOString().split('T')[0]}.xlsx`;

    // Descargar archivo
    XLSX.writeFile(wb, nombreArchivo);

    Swal.fire({
        icon: 'success',
        title: 'Exportado',
        text: `Excel exportado: ${fletesParaExportar.length} registros`,
        timer: 2000,
        showConfirmButton: false
    });
});

// ========== INTERACCIÓN MES COLOREADO ==========
function renderizarMeses() {
    const grid = document.getElementById('mesesGrid');
    if (!grid) return;

    const anioFiltro = filtroAnio.value;
    const mesesNombres = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun',
        'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

    grid.innerHTML = '';

    mesesNombres.forEach((nombreMes, index) => {
        const mesNum = String(index + 1).padStart(2, '0');

        // Obtener fletes del mes (y año si está filtrado)
        const fletesDelMes = todosLosFletes.filter(flete => {
            const coincideMes = flete.fecha.includes(`-${mesNum}-`);
            const coincideAnio = anioFiltro ? flete.fecha.startsWith(anioFiltro) : true;
            return coincideMes && coincideAnio;
        });

        // Lógica de color
        let colorClass = 'gris';
        if (fletesDelMes.length > 0) {
            const todosCompletos = fletesDelMes.every(f =>
                f.estadoFlete === 'completado' &&
                f.numeroFactura &&
                f.numeroFactura.trim() !== ''
            );
            colorClass = todosCompletos ? 'verde' : 'amarillo';
        }

        // Chip activo si coincide con el filtro de mes actual
        const estaActivo = filtroMes.value === mesNum;
        const activoClass = estaActivo ? ' activo' : '';

        const fletesPendientes = fletesDelMes.filter(f =>
            f.estadoFlete !== 'completado' ||
            !f.numeroFactura ||
            f.numeroFactura.trim() === ''
        );

        const chip = document.createElement('div');
        chip.className = `mes-chip ${colorClass}${activoClass}`;
        chip.dataset.mes = mesNum;
        chip.innerHTML = `
        <span class="mes-nombre">${nombreMes}</span>
        ${colorClass === 'amarillo'
                ? `<span class="mes-count">${fletesPendientes.length} pendiente${fletesPendientes.length !== 1 ? 's' : ''}</span>`
                : ''}
`;


        chip.addEventListener('click', () => {
            // Toggle: si ya está activo, deseleccionar
            filtroMes.value = filtroMes.value === mesNum ? '' : mesNum;
            aplicarFiltros();
        });

        grid.appendChild(chip);
    });
}
