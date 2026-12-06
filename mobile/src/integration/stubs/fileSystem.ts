/**
 * Sustituto de expo-file-system para las pruebas de integración en Node. Solo existe para que
 * los servicios se puedan importar: estas pruebas no suben fotos (eso requiere Cloudinary).
 */
export enum UploadType {
  BINARY_CONTENT = 0,
  MULTIPART = 1,
}

export class File {
  constructor(readonly uri: string) {}
  get exists(): boolean {
    return false;
  }
}
