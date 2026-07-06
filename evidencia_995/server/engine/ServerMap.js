/** Mapa 10×10 con paredes únicamente en el borde (col/row 0 y 9). */
export class ServerMap {
  isSolid(col, row) {
    return col <= 0 || row <= 0 || col >= 9 || row >= 9;
  }
}
