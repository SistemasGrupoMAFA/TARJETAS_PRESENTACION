export class ErrorApi extends Error {
  constructor(mensaje: string, public status: number) { super(mensaje); this.name = 'ErrorApi' }
}
export class ErrorValidacion extends Error {
  constructor(mensaje: string) { super(mensaje); this.name = 'ErrorValidacion' }
}
export class ErrorPermiso extends Error {
  constructor(mensaje = 'No tienes permiso para esta acción') { super(mensaje); this.name = 'ErrorPermiso' }
}
