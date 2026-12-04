// Prima dei fogli di stile, perché la pagina non lampeggi chiara: la sala radio sta spesso in penombra.
try {
    const scelta = JSON.parse(localStorage.getItem('orion.sala-radio') || '{}').tema;
    document.documentElement.dataset.theme = scelta === 'light' ? 'light' : 'dark';
} catch { /* resta scura */ }
