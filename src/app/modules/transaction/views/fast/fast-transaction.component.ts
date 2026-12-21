import { CommonModule } from '@angular/common';
import { Component, OnInit, ViewEncapsulation } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { MovementOfArticle, Transaction } from '@types';
import { MovementOfArticleService } from 'app/core/services/movement-of-article.service';
import { TransactionService } from 'app/core/services/transaction.service';
import { HeaderTransactionComponent } from './components/header-transaction/header-transaction.component';

// Vista previa de la venta rápida. Se abre a mano en /transaction/view/fast/:id.
// El POS sigue entrando por editar-transaccion. El alta y el redirect los cambiamos cuando esta pantalla cierre una venta.
// Orden: catálogo, alta del renglón con artículo y cantidad, total que devuelve el back, cobro.
@Component({
  selector: 'app-fast-transaction',
  standalone: true,
  imports: [CommonModule, HeaderTransactionComponent],
  templateUrl: './fast-transaction.component.html',
  styleUrls: ['./fast-transaction.component.scss'],
  encapsulation: ViewEncapsulation.None,
})
export class FastTransactionComponent implements OnInit {
  transaction: Transaction;
  movements: MovementOfArticle[] = [];
  loading = false;
  error = '';

  constructor(
    private route: ActivatedRoute,
    private transactionService: TransactionService,
    private movementOfArticleService: MovementOfArticleService
  ) {}

  ngOnInit(): void {
    const id = this.route.snapshot.params['id'];
    this.load(id);
  }

  private load(id: string): void {
    this.loading = true;
    this.error = '';
    this.transactionService.getTransaction(id).subscribe(
      (result) => {
        if (!result?.transaction) {
          this.loading = false;
          this.error = 'No se encontró la transacción.';
          return;
        }
        this.transaction = result.transaction;
        this.movementOfArticleService.getMovementsOfArticlesByTransaction(id).subscribe(
          (movementsResult) => {
            this.movements = Array.isArray(movementsResult?.result) ? movementsResult.result : [];
            this.loading = false;
          },
          () => {
            this.loading = false;
            this.error = 'No se pudieron cargar los renglones.';
          }
        );
      },
      () => {
        this.loading = false;
        this.error = 'No se pudo cargar la transacción.';
      }
    );
  }
}
