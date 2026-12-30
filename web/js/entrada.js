// El CRM antes estaba en la direccion pelada y ahora esta en crm.html (/crm).
// Los accesos guardados del equipo ("/#/panel") y los links del mail para cambiar la
// contraseña siguen llegando aca: se mandan al CRM. Un cliente nunca trae eso en la direccion.
if (/^#(\/|.*\b(access_token|type=recovery|error_code)=?)/.test(location.hash)) {
  location.replace(`crm.html${location.search}${location.hash}`);
}
