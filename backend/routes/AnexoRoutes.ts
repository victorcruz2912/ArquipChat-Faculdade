import {
    Router,
  } from 'express';
  
  import {
    baixarAnexo,
  } from '../controllers/AnexoController.js';
  
  import {
    autenticar,
  } from '../middlewares/Autenticar.js';
  
  const router =
    Router();
  
  /*
   * O ID do anexo é apenas um identificador.
   * baixarAnexo reaplica a autorização do ticket antes de entregar bytes.
   */
  router.get(
    '/:id',
    autenticar,
    baixarAnexo
  );
  
  export default router;
  