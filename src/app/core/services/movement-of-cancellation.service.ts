import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

import { ModelService } from 'app/core/services/model.service';
import { environment } from 'environments/environment';
import { AuthService } from './auth.service';

@Injectable({
  providedIn: 'root',
})
export class MovementOfCancellationService extends ModelService {
  constructor(
    public _http: HttpClient,
    public _authService: AuthService
  ) {
    super(
      `movements-of-cancellations`, // PATH
      _http,
      _authService
    );
  }

  public deleteMovementsOfCancellationByDestination(transactionDestination: string): Observable<any> {
    const URL = `${environment.apiv2}/movements-of-cancellations/by-destination/${encodeURIComponent(transactionDestination)}`;

    return this._http
      .delete(URL, {
        headers: new HttpHeaders().set('Content-Type', 'application/json').set('Authorization', this._authService.getToken()),
      })
      .pipe(
        map((res) => {
          return res;
        }),
        catchError((err) => {
          return of(err);
        })
      );
  }

  public updateByDestination(transactionDestination: string, movements: any[]): Observable<any> {
    const URL = `${environment.apiv2}/movements-of-cancellations/by-destination`;

    const headers = new HttpHeaders()
      .set('Content-Type', 'application/json')
      .set('Authorization', this._authService.getToken());

    return this._http
      .put(
        URL,
        { transactionDestination, movements },
        {
          headers: headers,
        }
      )
      .pipe(
        map((res) => {
          return res;
        }),
        catchError((err) => {
          return of(err);
        })
      );
  }
}
