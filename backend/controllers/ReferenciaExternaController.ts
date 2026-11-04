import {
    Request,
    Response,
  } from 'express';
  
  import {
    catalogoReferencias,
  } from '../services/ReferenciaExterna.js';
  
  export async function listarCatalogoReferencias(
    _req: Request,
    res: Response
  ) {
    res.json(
      catalogoReferencias()
    );
  }
  