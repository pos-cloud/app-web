import { HttpClient, HttpHeaders, HttpResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { ApiResponse } from '@types';
import { ModelService } from 'app/core/services/model.service';
import { environment } from 'environments/environment';
import { Observable, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { AuthService } from './auth.service';
@Injectable({
  providedIn: 'root',
})
export class ApplicationService extends ModelService {
  constructor(
    public _http: HttpClient,
    public _authService: AuthService
  ) {
    super(
      `applications`, // PATH
      _http,
      _authService
    );
  }

  public authorizeClaude(body: { codeChallenge: string; redirectUri: string }): Observable<any> {
    const headers = new HttpHeaders()
      .set('Content-Type', 'application/json')
      .set('Authorization', this._authService.getToken());

    return this._http.post(`${environment.apiv2}/claude-authorize`, body, { headers }).pipe(catchError((err) => of(err)));
  }

  /** Planilla de socios para importar en HikCentral. Headers: X-Exported-Count y X-Skipped-Count. */
  public downloadAccessControlExcel(): Observable<HttpResponse<Blob>> {
    const headers = new HttpHeaders().set('Authorization', this._authService.getToken());

    return this._http.get(`${environment.apiv2}/access-control/excel`, {
      headers,
      responseType: 'blob',
      observe: 'response',
    });
  }

  public connectAccessControl(body: { appKey?: string; secretKey?: string; accessLevelId?: string }): Observable<ApiResponse> {
    return this._http.post<ApiResponse>(`${environment.apiv2}/access-control/connect`, body, { headers: this.authHeaders() });
  }

  public getAccessControlLevels(): Observable<ApiResponse> {
    return this._http.get<ApiResponse>(`${environment.apiv2}/access-control/access-levels`, { headers: this.authHeaders() });
  }

  public syncAccessControlMembers(): Observable<ApiResponse> {
    return this._http.post<ApiResponse>(`${environment.apiv2}/access-control/sync`, {}, { headers: this.authHeaders() });
  }

  private authHeaders(): HttpHeaders {
    return new HttpHeaders().set('Content-Type', 'application/json').set('Authorization', this._authService.getToken());
  }
}
